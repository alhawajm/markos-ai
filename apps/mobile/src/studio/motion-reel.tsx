import React, { useEffect, useMemo, useRef, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image, Pressable, View, Modal, ScrollView } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";
import { ArrowLeft, ArrowRight, Check, Plus, Share2, Trash2, Upload } from "lucide-react-native";
import {
  blankScene,
  fillReelArtwork,
  motionOptions,
  moveScene,
  planReel,
  reelDuration,
  reelLimit,
  reelReadingTip,
  savedBoard,
  type ContentRecord,
  type MediaAssetRecord,
  type MediaGenerationJobRecord,
  type MotionReelOptions,
  type ReelBoard,
  type ReelScene
} from "@markos/shared-types";
import { useAccount, useAppearance } from "../providers";
import { Button, Disclosure, Field, IconButton, Notice, Row, Segmented, TextAction, Txt } from "../ui";
import { errorMessage, LocalAppError } from "../errors";
import { StudioDeviceStore, type MotionSnapshot } from "./device-store";
import { newRequestId } from "../request-id";
import { sessionController } from "../auth/transport";
import { ReelPlayer } from "./reel-player";

export function MotionReel({
  item,
  job,
  narration,
  mediaId,
  disabled,
  duration,
  assets,
  generate
}: {
  item: ContentRecord;
  job: MediaGenerationJobRecord | null | undefined;
  narration: boolean;
  mediaId: string;
  disabled: boolean;
  duration: number;
  assets: MediaAssetRecord[];
  generate: (motion: MotionReelOptions) => Promise<void>;
}) {
  const { api, scope, epoch, session, queryClient } = useAccount();
  const device = useMemo(() => new StudioDeviceStore(scope, epoch, item.id, session.workspace.id), [scope, epoch, item.id, session.workspace.id]);
  const { t, colors, rtl } = useAppearance();
  const [restored, restore] = useState<MotionSnapshot>();
  const [changes, setChanges] = useState<ReelBoard>();
  const [selected, select] = useState(0);
  const [choosing, choose] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [preview, setPreview] = useState<{ key: string; file: File }>();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    let current = true;
    void device
      .readMotion(mediaId)
      .then((saved) => {
        if (current) restore(saved);
      })
      .catch((e) => {
        if (current) setError(errorMessage(e, t));
      });
    return () => {
      current = false;
    };
  }, [device, mediaId, attempt]);
  useEffect(
    () => () => {
      if (preview?.file.exists) preview.file.delete();
    },
    [preview]
  );
  const prior = job?.contentMediaItemId === mediaId ? savedBoard(job.motion) : null;
  const legacy =
    restored && !restored.board && (restored.artworkId || restored.cards.some(Boolean))
      ? {
          ...planReel(item, duration),
          scenes: (restored.cards.some(Boolean) ? restored.cards.filter(Boolean) : [""]).map((text) => ({ artworkId: restored.artworkId, text }))
        }
      : null;
  const board = changes ?? (restored?.jobId === job?.id ? restored?.board : null) ?? prior ?? restored?.board ?? legacy ?? planReel(item, duration);
  const index = Math.min(selected, board.scenes.length - 1),
    scene = board.scenes[index]!;
  const tip = reelReadingTip(board, index, duration, t);
  const options = motionOptions(board, duration);
  const key = JSON.stringify([duration, options]);
  const current = preview?.key === key ? preview : undefined;
  const locked = disabled || !!busy || !restored;
  const available = assets.filter((a) => a.mimeType === "image/jpeg" && a.sizeBytes <= 8_000_000);
  function update(next: ReelBoard) {
    setChanges(next);
    setPreview(undefined);
    setError("");
    void device
      .saveMotion(mediaId, { artworkId: null, cards: ["", "", ""], board: next, jobId: job?.id ?? null })
      .catch(() => setError(t("Couldn’t save changes on this phone.", "تعذر حفظ التغييرات على الهاتف.")));
  }
  function patch(fields: Partial<ReelScene>) {
    update({ ...board, scenes: board.scenes.map((s, i) => (i === index ? { ...s, ...fields } : s)) });
  }
  function move(to: number) {
    update(moveScene(board, index, to));
    select(to);
  }
  const inFlight = useRef(false);
  async function work(label: string, action: () => Promise<void>) {
    if (locked || inFlight.current) return;
    inFlight.current = true;
    setBusy(label);
    setError("");
    try {
      await action();
    } catch (e) {
      if (mounted.current) setError(errorMessage(e, t));
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy("");
    }
  }
  async function add(asset: MediaAssetRecord) {
    sessionController.assertEpoch(epoch);
    if (!mounted.current) return;
    queryClient.setQueryData<MediaAssetRecord[]>([scope, "media"], (old) => [asset, ...(old ?? []).filter((a) => a.id !== asset.id)]);
    patch({ artworkId: asset.id });
    choose(false);
    await queryClient.invalidateQueries({ queryKey: [scope, "media"] });
  }
  async function upload() {
    const picked = await DocumentPicker.getDocumentAsync({ type: "image/jpeg", copyToCacheDirectory: true });
    if (picked.canceled) return;
    sessionController.assertEpoch(epoch);
    const file = picked.assets[0]!,
      data = new File(file.uri);
    if ((file.size ?? data.size) > 8_000_000) throw new LocalAppError(t("Choose a JPEG up to 8 MB.", "اختر صورة JPEG بحجم ٨ ميغابايت كحد أقصى."));
    await add(await api.uploadMedia({ type: "IMAGE", reelSource: true, filename: file.name, mimeType: "image/jpeg", base64Data: await data.base64() }));
  }
  const missing = board.scenes.filter((s) => !s.artworkId).length;
  const generateLabel = t(
    "Create " + missing + (missing === 1 ? " AI image" : " AI images") + " & preview",
    "توليد صور المشاهد المتبقية (" + missing + ") ومعاينة الريل"
  );
  async function illustrate() {
    const complete = await fillReelArtwork(
      board,
      item.mediaItems[0]?.visualDirection ?? "",
      async (i, text, shot) => {
        sessionController.assertEpoch(epoch);
        if (!mounted.current) throw new Error("Closed");
        setBusy(t("Creating scene " + (i + 1) + " of " + board.scenes.length + "…", "إعداد المشهد " + (i + 1) + " من " + board.scenes.length + "…"));
        const asset = await api.generateReelScene(item.id, i, text, shot);
        sessionController.assertEpoch(epoch);
        if (!mounted.current) throw new Error("Closed");
        queryClient.setQueryData<MediaAssetRecord[]>([scope, "media"], (old) => [asset, ...(old ?? []).filter((a) => a.id !== asset.id)]);
        return asset.id;
      },
      update
    );
    if (!mounted.current) return;
    setBusy(t("Rendering preview…", "جارٍ إعداد المعاينة…"));
    await render(motionOptions(complete, duration));
  }
  async function render(recipe = options) {
    if (!recipe) return;
    const { base64Data } = await api.previewMotionReel(recipe, reelDuration(duration));
    sessionController.assertEpoch(epoch);
    if (!mounted.current) return;
    const file = new File(Paths.cache, "markos-" + newRequestId() + ".mp4");
    file.create();
    file.write(base64Data, { encoding: "base64" });
    setPreview({ key: JSON.stringify([duration, recipe]), file });
  }
  const names = [t("Opening", "البداية"), t("Detail", "التفاصيل"), t("Closing", "الخاتمة")];
  const opts = (values: string[], labels: string[]) => values.map((value, i) => ({ value, label: labels[i]! }));
  const controls = (
    <>
      {error ? <Notice error>{error}</Notice> : null}
      {error && !restored ? <Button secondary label={t("Retry", "أعد المحاولة")} onPress={() => retry((n) => n + 1)} /> : null}
      <Button
        disabled={locked || !options}
        busy={!!busy}
        label={busy || (current ? t("Use Reel in draft", "استخدام الريل في المسودة") : t("Preview Reel", "معاينة الريل"))}
        onPress={() =>
          void work(t("Preparing…", "جارٍ التجهيز…"), async () => {
            if (current && options) {
              await generate(options);
              setPreview(undefined);
            } else await render();
          })
        }
      />
    </>
  );
  return (
    <View style={{ gap: 14 }}>
      <Txt variant="label">
        {t("Motion Reel", "ريل متحرك")} · 9:16 · {duration}s
      </Txt>
      {current ? (
        <Modal
          visible
          animationType="slide"
          onRequestClose={() => {
            if (!busy) setPreview(undefined);
          }}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.surfaceMuted }}>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 16, justifyContent: "center", flexGrow: 1 }}>
              <Txt variant="heading">{t("Reel preview", "معاينة الريل")}</Txt>
              <ReelPlayer key={current.file.uri} uri={current.file.uri} />
              <Row style={{ justifyContent: "space-between" }}>
                <TextAction disabled={locked} label={t("Edit scenes", "تعديل المشاهد")} onPress={() => setPreview(undefined)} />
                <TextAction
                  disabled={locked}
                  icon={Share2}
                  label={t("Share", "مشاركة")}
                  onPress={() =>
                    void work(t("Sharing…", "جارٍ المشاركة…"), async () => {
                      if (!(await Sharing.isAvailableAsync()))
                        throw new LocalAppError(t("Sharing unavailable on this device.", "المشاركة غير متاحة على هذا الجهاز."));
                      await Sharing.shareAsync(current.file.uri, { mimeType: "video/mp4", UTI: "public.mpeg-4" });
                    })
                  }
                />
              </Row>
              {controls}
            </ScrollView>
          </SafeAreaView>
        </Modal>
      ) : (
        <>
          <Row style={{ gap: 8 }}>
            {board.scenes.map((s, i) => {
              const image = available.find((asset) => asset.id === s.artworkId);
              return (
                <Pressable
                  key={i}
                  disabled={locked}
                  accessibilityRole="button"
                  accessibilityState={{ selected: index === i }}
                  onPress={() => select(i)}
                  style={{ flex: 1, maxWidth: 140, gap: 5 }}
                >
                  <View
                    style={{
                      aspectRatio: 0.82,
                      overflow: "hidden",
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: { lagoon: "#115966", plum: "#703e64", earth: "#8a422d" }[board.palette],
                      borderRadius: 14,
                      borderWidth: 2,
                      borderColor: index === i ? "#079dc5" : "transparent"
                    }}
                  >
                    {image ? <Image source={{ uri: image.publicUrl }} style={{ position: "absolute", width: "100%", height: "100%", opacity: 0.65 }} /> : null}
                    <Txt variant="meta" numberOfLines={3} style={{ padding: 6, textAlign: "center", color: "white" }}>
                      {s.text || (!image ? t("Add title", "أضف عنواناً") : "")}
                    </Txt>
                    {index === i ? (
                      <View style={{ position: "absolute", right: 6, top: 6, borderRadius: 12, padding: 3, backgroundColor: "#152125" }}>
                        <Check size={13} color="white" />
                      </View>
                    ) : null}
                  </View>
                  <Txt variant="meta" style={{ textAlign: "center" }}>
                    {i + 1} · {names[i === 1 && board.scenes.length === 2 ? 2 : i]}
                  </Txt>
                </Pressable>
              );
            })}
            {board.scenes.length < reelLimit(duration) ? (
              <Pressable
                accessibilityRole="button"
                disabled={locked}
                style={{ flex: 1, maxWidth: 140, gap: 5 }}
                onPress={() => {
                  select(board.scenes.length);
                  update({ ...board, scenes: [...board.scenes, blankScene()] });
                }}
              >
                <View
                  style={{
                    aspectRatio: 0.82,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderStyle: "dashed",
                    borderColor: colors.border,
                    alignItems: "center",
                    justifyContent: "center"
                  }}
                >
                  <Plus color={colors.text} size={24} />
                </View>
                <Txt variant="meta" style={{ textAlign: "center" }}>
                  {t("Add scene", "أضف مشهداً")}
                </Txt>
              </Pressable>
            ) : null}
          </Row>
          <Field
            label={t("On-screen text", "النص على الشاشة")}
            multiline
            editable={!locked}
            value={scene.text}
            maxLength={160}
            onChangeText={(text) => patch({ text })}
          />
          {tip ? (
            <Txt variant="meta" muted>
              {tip}
            </Txt>
          ) : null}
          <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
            <TextAction disabled={locked} label={t("Background", "الخلفية")} selected={choosing} onPress={() => choose(!choosing)} />
            {board.scenes.length > 1 ? (
              <Row>
                <IconButton
                  icon={rtl ? ArrowRight : ArrowLeft}
                  disabled={locked || !index}
                  label={t("Move earlier", "تقديم المشهد")}
                  onPress={() => move(index - 1)}
                />
                <IconButton
                  icon={rtl ? ArrowLeft : ArrowRight}
                  disabled={locked || index === board.scenes.length - 1}
                  label={t("Move later", "تأخير المشهد")}
                  onPress={() => move(index + 1)}
                />
                <IconButton
                  icon={Trash2}
                  disabled={locked}
                  label={t("Remove scene", "حذف المشهد")}
                  onPress={() => {
                    update({ ...board, scenes: board.scenes.filter((_, i) => i !== index) });
                    select(Math.max(0, index - 1));
                  }}
                />
              </Row>
            ) : null}
          </Row>
          {choosing ? (
            <View style={{ gap: 6 }}>
              <TextAction
                disabled={locked}
                icon={Upload}
                label={t("Upload JPEG", "رفع صورة")}
                onPress={() => void work(t("Uploading…", "جارٍ الرفع…"), upload)}
              />
              <TextAction
                disabled={locked || (!scene.text.trim() && !item.mediaItems[0]?.visualDirection)}
                label={t("Generate image with AI", "توليد صورة بالذكاء الاصطناعي")}
                onPress={() =>
                  void work(t("Creating image…", "جارٍ إعداد الصورة…"), async () =>
                    add(await api.generateReelScene(item.id, index, scene.text, item.mediaItems[0]?.visualDirection ?? ""))
                  )
                }
              />
              <TextAction
                disabled={locked}
                selected={!scene.artworkId}
                label={t("Title card", "بطاقة عنوان")}
                onPress={() => {
                  patch({ artworkId: null });
                  choose(false);
                }}
              />
              {available.map((a) => (
                <TextAction
                  key={a.id}
                  disabled={locked}
                  selected={scene.artworkId === a.id}
                  label={a.filename}
                  onPress={() => {
                    patch({ artworkId: a.id });
                    choose(false);
                  }}
                />
              ))}
            </View>
          ) : null}
          <Disclosure title={t("Style & sound", "النمط والصوت")}>
            {board.scenes.some((s) => !s.artworkId) ? (
              <>
                <Txt variant="meta">{t("Title design", "تصميم العناوين")}</Txt>
                <Segmented
                  value={board.artworkStyle ?? "silk"}
                  options={opts(["silk", "paper", "glow"], [t("Silk", "حرير"), t("Paper", "ورق"), t("Glow", "وهج")])}
                  disabled={locked}
                  onChange={(v) => update({ ...board, artworkStyle: v as ReelBoard["artworkStyle"] })}
                />
                <Txt variant="meta">{t("Title colors", "ألوان العناوين")}</Txt>
                <Segmented
                  value={board.palette}
                  options={opts(["lagoon", "plum", "earth"], [t("Lagoon", "فيروزي"), t("Plum", "أرجواني"), t("Earth", "ترابي")])}
                  disabled={locked}
                  onChange={(v) => update({ ...board, palette: v as ReelBoard["palette"] })}
                />
              </>
            ) : null}
            {board.scenes.length > 1 ? (
              <>
                <Txt variant="meta">{t("Transition", "الانتقال")}</Txt>
                <Segmented
                  value={board.transition}
                  options={opts(["fade", "slide", "cut"], [t("Dissolve", "تلاشي"), t("Slide", "انزلاق"), t("Cut", "قطع")])}
                  disabled={locked}
                  onChange={(v) => update({ ...board, transition: v as ReelBoard["transition"] })}
                />
              </>
            ) : null}
            <Txt variant="meta">{t("Music", "الموسيقى")}</Txt>
            <Segmented
              value={board.music}
              options={opts(["off", "warm", "bright"], [t("None", "بدون"), t("Warm", "هادئة"), t("Bright", "حيوية")])}
              disabled={locked}
              onChange={(v) => update({ ...board, music: v as ReelBoard["music"] })}
            />
            {narration || board.voice !== "off" ? (
              <>
                <Txt variant="meta">{t("Read titles aloud", "قراءة العناوين")}</Txt>
                <Segmented
                  value={board.voice}
                  options={opts(["off", "en", "ar"], [t("Off", "بدون"), "English", "العربية"])}
                  disabled={locked}
                  onChange={(v) => update({ ...board, voice: v as ReelBoard["voice"] })}
                />
              </>
            ) : null}
          </Disclosure>
          {options && missing > 0 && board.scenes.length > 1 ? (
            <View style={{ gap: 6 }}>
              <Button secondary disabled={locked} label={generateLabel} onPress={() => void work(generateLabel, illustrate)} />
              <Txt variant="meta" muted>
                {t(
                  "Uses image credits. Your photos stay in place. Preview Reel uses the current artwork and titles.",
                  "يستخدم رصيد الصور مع الحفاظ على صورك. معاينة الريل تستخدم الصور والعناوين الحالية."
                )}
              </Txt>
            </View>
          ) : null}
          {!options ? (
            <Txt variant="meta" muted>
              {board.scenes.length > reelLimit(duration)
                ? t("Choose 8 or 12 seconds for three scenes.", "اختر ٨ أو ١٢ ثانية لثلاثة مشاهد.")
                : t("Add a title or photo to every scene. Narration needs text.", "أضف نصاً أو صورة لكل مشهد. التعليق الصوتي يحتاج إلى نص.")}
            </Txt>
          ) : null}
        </>
      )}
      {!current ? controls : null}
    </View>
  );
}
