"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, Check, Plus, Trash2, Upload } from "lucide-react";
import type { MarkosApiClient } from "@markos/api-client";
import {
  blankScene,
  fillReelArtwork,
  motionOptions,
  moveScene,
  planReel,
  reelDuration,
  reelLimit,
  reelReadingTip,
  reelFootage,
  reelShotPrompt,
  reelCaptureTip,
  reelWithClosingCard,
  reelFlowGuide,
  reelFlowPlan,
  reelFlowUrl,
  savedBoard,
  type ContentRecord,
  type MotionReelOptions,
  type MediaAssetRecord,
  type ReelBoard,
  type ReelScene
} from "@markos/shared-types";
import { readPostPhoto } from "./post-design-storage";

export function MotionReelComposer({
  api,
  assets,
  item,
  previous,
  narration,
  duration,
  disabled,
  t,
  onUploaded,
  generate
}: {
  api: MarkosApiClient;
  assets: MediaAssetRecord[];
  item: ContentRecord;
  previous: MotionReelOptions | undefined;
  narration: boolean;
  duration: number;
  disabled: boolean;
  t: (en: string, ar: string) => string;
  onUploaded: (asset: MediaAssetRecord) => void;
  generate: (motion: MotionReelOptions) => Promise<void>;
}) {
  const [changes, setChanges] = useState<ReelBoard>();
  const board = changes ?? savedBoard(previous) ?? planReel(item, duration);
  const [selected, select] = useState(0);
  const index = Math.min(selected, board.scenes.length - 1);
  const scene = board.scenes[index]!;
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ key: string; url: string; file: File }>();
  const input = useRef<HTMLInputElement>(null);
  const { available, activeClip, hasClip, canExtend, continuous, extend } = reelFootage(board, index, assets);
  const withClosingCard = reelWithClosingCard(board, duration, index, activeClip);
  const closingLabel = t("Use an 8s clip for scenes 1–2", "استخدم مقطعًا من ٨ ثوانٍ للمشهدين ١ و٢");
  const [shortShot, setShortShot] = useState(false);
  const shotPrompt = reelShotPrompt(item, board, duration, index, shortShot);
  const captureTip = reelCaptureTip(board, duration, index, t);
  const shotChoice = shortShot
    ? duration === 12
      ? t("Use scenes 1–2 · 8s", "استخدام المشهدين ١ و٢ · ٨ ثوانٍ")
      : t("Use full Reel · 8s", "استخدام الريل بالكامل · ٨ ثوانٍ")
    : t("Use just this scene · 4s", "استخدام هذا المشهد فقط · ٤ ثوانٍ");
  const uploadHint = t("Choose a JPEG or MP4 up to 8 MB.", "اختر صورة JPEG أو مقطع MP4 حتى ٨ ميغابايت.");
  const guide = reelFlowGuide(board, duration, index, t, shortShot);
  const flowPlan = reelFlowPlan(board, duration, index, shortShot);
  const splitLabel = t("Split into two scenes", "التقسيم إلى مشهدين");
  const importLabel = t("Import clip", "استيراد المقطع");
  const clipLabel =
    duration === 12
      ? t("Use a 12s clip throughout", "استخدام مقطع مدته ١٢ ثانية للريل بالكامل")
      : t("Use this clip across all scenes", "استخدام هذا المقطع لكل المشاهد");
  const soundLabel = t("Use clip sound", "صوت المقطع الأصلي");
  const sourceLabel = t("Need footage?", "تحتاج مقطع فيديو؟");
  const external = t("Open Google Flow", "فتح Google Flow");
  const tip = reelReadingTip(board, index, duration, t);
  const options = motionOptions(board, duration);
  const key = JSON.stringify([options, duration]);
  const locked = disabled || !!busy;
  const current = preview?.key === key ? preview : undefined;
  const names = [t("Opening", "البداية"), t("Detail", "التفاصيل"), t("Closing", "الخاتمة")];
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview]
  );
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const player = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (current && player.current) {
      player.current.scrollIntoView({ block: "center", inline: "nearest" });
      player.current.focus({ preventScroll: true });
    }
  }, [current]);
  function update(next: ReelBoard) {
    setChanges(next);
    setPreview(undefined);
    setError("");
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
    } catch (problem) {
      if (!(problem instanceof Error && problem.name === "AbortError"))
        setError(problem instanceof Error ? problem.message : t("Please try again.", "حاول مجدداً."));
    } finally {
      inFlight.current = false;
      setBusy("");
    }
  }
  function addImage(asset: MediaAssetRecord) {
    onUploaded(asset);
    patch({ artworkId: asset.id });
  }
  function upload(file: File) {
    void work(t("Uploading…", "جارٍ الرفع…"), async () => {
      const clip = file.type === "video/mp4";
      if ((!clip && file.type !== "image/jpeg") || file.size > 8_000_000) throw new Error(uploadHint);
      addImage(
        await api.uploadMedia({
          type: clip ? "VIDEO" : "IMAGE",
          reelSource: true,
          filename: file.name,
          mimeType: file.type,
          base64Data: await readPostPhoto(file)
        })
      );
    });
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
        if (!mounted.current) throw new Error("Closed");
        setBusy(t("Creating scene " + (i + 1) + " of " + board.scenes.length + "…", "إعداد المشهد " + (i + 1) + " من " + board.scenes.length + "…"));
        const asset = await api.generateReelScene(item.id, i, text, shot);

        if (!mounted.current) throw new Error("Closed");
        onUploaded(asset);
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
    const file = new File([Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0))], "markos-reel.mp4", { type: "video/mp4" });
    if (!mounted.current) return;
    setPreview({ key: JSON.stringify([recipe, duration]), file, url: URL.createObjectURL(file) });
  }
  return (
    <section className="motion-reel-composer" aria-label={t("Motion Reel", "ريل متحرك")}>
      <h3>
        {t("Motion Reel", "ريل متحرك")} <small>9:16 · {duration}s</small>
      </h3>
      {current ? (
        <div className="reel-player">
          <video ref={player} controls playsInline src={current.url} aria-label={t("Reel preview", "معاينة الريل")} />
          <div className="reel-row">
            <button type="button" disabled={locked} onClick={() => setPreview(undefined)}>
              {t("Edit scenes", "تعديل المشاهد")}
            </button>
            {navigator.canShare?.({ files: [current.file] }) ? (
              <button
                type="button"
                disabled={locked}
                onClick={() => void work(t("Sharing…", "جارٍ المشاركة…"), () => navigator.share({ files: [current.file] }))}
              >
                {t("Share", "مشاركة")}
              </button>
            ) : null}
            <a href={current.url} download={current.file.name}>
              {t("Download", "تنزيل")}
            </a>
          </div>
        </div>
      ) : (
        <>
          <div className="reel-strip">
            {board.scenes.map((s, i) => {
              const asset = available.find((a) => a.id === s.artworkId);
              return (
                <button key={i} type="button" aria-pressed={index === i} disabled={locked} onClick={() => select(i)}>
                  <span className={"reel-frame " + board.palette}>
                    {asset?.mimeType === "video/mp4" ? (
                      <video src={asset.publicUrl} muted playsInline preload="metadata" aria-label={asset.filename} />
                    ) : asset?.publicUrl ? (
                      <Image fill unoptimized src={asset.publicUrl} alt="" />
                    ) : null}
                    <span dir="auto">{s.text || (!asset ? t("Add title", "أضف عنواناً") : "")}</span>
                    {i === index ? <Check size={17} /> : null}
                  </span>
                  {i + 1} · {names[i === 1 && board.scenes.length === 2 ? 2 : i]}
                </button>
              );
            })}
            {board.scenes.length < reelLimit(duration) ? (
              <button
                type="button"
                disabled={locked}
                onClick={() => {
                  update({ ...board, scenes: [...board.scenes, blankScene()] });
                  select(board.scenes.length);
                }}
              >
                <span className="reel-frame reel-add">
                  <Plus />
                </span>
                {t("Add scene", "إضافة مشهد")}
              </button>
            ) : null}
          </div>
          <label className="studio-field">
            <span>{t("On-screen text", "النص على الشاشة")}</span>
            <textarea rows={2} dir="auto" disabled={locked} maxLength={160} value={scene.text} onChange={(e) => patch({ text: e.target.value })} />
          </label>
          {tip ? <small className="reel-reading-tip">{tip}</small> : null}
          <label className="studio-field">
            <span>{t("Background", "الخلفية")}</span>
            <select disabled={locked} value={scene.artworkId ?? ""} onChange={(e) => patch({ artworkId: e.target.value || null })}>
              <option value="">{t("Title card", "بطاقة عنوان")}</option>
              {available.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.filename}
                </option>
              ))}
            </select>
          </label>
          <input
            ref={input}
            hidden
            type="file"
            accept="image/jpeg,video/mp4"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) upload(file);
            }}
          />
          <div className="reel-row">
            <button type="button" disabled={locked} onClick={() => input.current?.click()}>
              <Upload size={16} />
              {t("Add photo or clip", "إضافة صورة أو مقطع")}
            </button>
            <button
              type="button"
              disabled={locked || (!scene.text.trim() && !item.mediaItems[0]?.visualDirection)}
              onClick={() =>
                void work(t("Creating scene image…", "جارٍ إعداد الصورة…"), async () =>
                  addImage(await api.generateReelScene(item.id, index, scene.text, item.mediaItems[0]?.visualDirection ?? ""))
                )
              }
            >
              {t("Generate image with AI", "توليد صورة بالذكاء الاصطناعي")}
            </button>
            {board.scenes.length > 1 ? (
              <>
                <button type="button" aria-label={t("Move earlier", "تقديم المشهد")} disabled={locked || index === 0} onClick={() => move(index - 1)}>
                  <ArrowUp size={18} />
                </button>
                <button
                  type="button"
                  aria-label={t("Move later", "تأخير المشهد")}
                  disabled={locked || index === board.scenes.length - 1}
                  onClick={() => move(index + 1)}
                >
                  <ArrowDown size={18} />
                </button>
                <button
                  type="button"
                  aria-label={t("Remove scene", "حذف المشهد")}
                  disabled={locked}
                  onClick={() => {
                    update({ ...board, scenes: board.scenes.filter((_, i) => i !== index) });
                    select(Math.max(0, index - 1));
                  }}
                >
                  <Trash2 size={18} />
                </button>
              </>
            ) : null}
          </div>
          {hasClip ? (
            <div className="reel-row">
              {withClosingCard ? (
                <button disabled={locked} type="button" onClick={() => update(withClosingCard)}>
                  {closingLabel}
                </button>
              ) : null}
              {canExtend ? (
                <button disabled={locked} type="button" onClick={() => update(extend())}>
                  {clipLabel}
                </button>
              ) : null}
              <label>
                <input type="checkbox" disabled={locked} checked={!!board.clipAudio} onChange={(e) => update({ ...board, clipAudio: e.target.checked })} />{" "}
                {soundLabel}
              </label>
            </div>
          ) : null}
          {!activeClip && (
            <details className="reel-guide">
              <summary>{sourceLabel}</summary>
              <p>{captureTip}</p>
              {flowPlan.canShorten ? (
                <button type="button" disabled={locked} onClick={() => setShortShot(!shortShot)}>
                  {shotChoice}
                </button>
              ) : null}
              <p>{guide}</p>
              {flowPlan.split ? (
                <button type="button" disabled={locked} onClick={() => update({ ...board, scenes: [...board.scenes, blankScene()] })}>
                  {splitLabel}
                </button>
              ) : (
                <>
                  <textarea readOnly dir="auto" aria-label={t("Shot prompt", "وصف التصوير")} value={shotPrompt} rows={5} onFocus={(e) => e.target.select()} />
                  <div className="reel-row">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(shotPrompt);
                          setCopied(shotPrompt);
                        } catch {
                          setError(t("Select the shot prompt and copy it.", "حدّد وصف التصوير ثم انسخه."));
                        }
                      }}
                    >
                      {copied === shotPrompt ? t("Copied", "تم النسخ") : t("Copy prompt", "نسخ الوصف")}
                    </button>
                    <a href={reelFlowUrl} target="_blank" rel="noreferrer">
                      {external} ↗
                    </a>
                    <button type="button" disabled={locked} onClick={() => input.current?.click()}>
                      {importLabel}
                    </button>
                  </div>
                </>
              )}
            </details>
          )}
          <details>
            <summary>{t("Style & sound", "النمط والصوت")}</summary>
            {(
              [
                [
                  "artworkStyle",
                  t("Title design", "تصميم العناوين"),
                  [
                    ["silk", t("Silk", "حرير")],
                    ["paper", t("Paper", "ورق")],
                    ["glow", t("Glow", "وهج")]
                  ]
                ],
                [
                  "palette",
                  t("Title colors", "ألوان العناوين"),
                  [
                    ["lagoon", t("Lagoon", "فيروزي")],
                    ["plum", t("Plum", "أرجواني")],
                    ["earth", t("Earth", "ترابي")]
                  ]
                ],
                [
                  "transition",
                  t("Transition", "الانتقال"),
                  [
                    ["fade", t("Dissolve", "تلاشي")],
                    ["slide", t("Slide", "انزلاق")],
                    ["cut", t("Cut", "قطع")]
                  ]
                ],
                [
                  "music",
                  t("Music", "الموسيقى"),
                  [
                    ["off", t("None", "بدون")],
                    ["warm", t("Warm", "هادئة")],
                    ["bright", t("Bright", "حيوية")]
                  ]
                ],
                [
                  "voice",
                  t("Read titles aloud", "قراءة العناوين"),
                  [
                    ["off", t("Off", "بدون")],
                    ["en", "English"],
                    ["ar", "العربية"]
                  ]
                ]
              ] as const
            ).map(([property, label, choices]) =>
              (property === "voice" && !narration && board.voice === "off") ||
              (property === "transition" && (board.scenes.length < 2 || continuous)) ||
              ((property === "palette" || property === "artworkStyle") && board.scenes.every((s) => s.artworkId)) ? null : (
                <label key={property} className="studio-field">
                  <span>{label}</span>
                  <select value={board[property]} disabled={locked} onChange={(e) => update({ ...board, [property]: e.target.value })}>
                    {choices.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
              )
            )}
          </details>
          {options && missing && board.scenes.length > 1 ? (
            <div className="reel-illustrate">
              <button type="button" className="studio-button" disabled={locked} onClick={() => void work(generateLabel, illustrate)}>
                {generateLabel}
              </button>
              <small>
                {t(
                  "Uses image credits. Your photos and clips stay in place. Preview Reel uses the current artwork and titles.",
                  "يستخدم رصيد الصور مع الحفاظ على صورك. معاينة الريل تستخدم الصور والعناوين الحالية."
                )}
              </small>
            </div>
          ) : null}
          {!options ? (
            <p>
              {board.scenes.length > reelLimit(duration)
                ? t("For three scenes, choose 8 or 12 seconds.", "اختر ٨ أو ١٢ ثانية لثلاثة مشاهد.")
                : t("Add text, a photo or a clip to each scene. Narration needs text.", "أضف نصاً أو صورة أو مقطعاً لكل مشهد. التعليق الصوتي يحتاج إلى نص.")}
            </p>
          ) : null}
        </>
      )}
      {error ? <p role="alert">{error}</p> : null}
      <button
        type="button"
        className="studio-button studio-button-primary"
        disabled={locked || !options}
        onClick={() =>
          void work(t("Preparing…", "جارٍ التجهيز…"), async () => {
            if (current && options) {
              await generate(options);
              setPreview(undefined);
            } else await render();
          })
        }
      >
        {busy || (current ? t("Use Reel in draft", "استخدام الريل في المسودة") : t("Preview Reel", "معاينة الريل"))}
      </button>
    </section>
  );
}
