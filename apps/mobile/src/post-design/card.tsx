import React, { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Image, Modal, Pressable, ScrollView, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router/react-navigation";
import { useRouter } from "expo-router";
import { CalendarDays, Pencil, Share2, X } from "lucide-react-native";
import {
  postChoiceReplies,
  preparePhotoPosts,
  type DesignContext,
  postFonts,
  postRatios,
  postBrief,
  layoutForTemplate,
  type ContentAuthoringOperation,
  type ContentRecord,
  type PostArtwork,
  type WorkspaceAssistantTurn
} from "@markos/shared-types";
import { BusinessDeviceStore } from "../business/device-store";
import { sessionController } from "../auth/transport";
import { errorMessage, LocalAppError } from "../errors";
import { canScheduleContent, readinessMessage, scheduleBlockers } from "../instagram/model";
import { TaskFeedback } from "../motion";
import { useAccount, useAppearance } from "../providers";
import { shareFile } from "../share-file";
import { PlannedTime } from "../studio/planned-time";
import { Button, Loading, Notice, Sheet, TextAction } from "../ui";
import { Picker, FontChoices, RatioChoices, StyleChoices, TemplateChoices } from "./choices";
import { PostEditor } from "./editor";
import { postDesignFile, removePostFile, savePostJpeg } from "./files";
import { canPublishPostRatio, newPostDesign, postOverlayCopy, postRatiosByValue, wantsPostIdeas, type PostDesignState } from "./model";
import { PostText, usePostFlowTheme } from "./theme";

export function ChatPostDesign({ context, turn, id, member = false }: { context: DesignContext; turn: WorkspaceAssistantTurn; id: string; member?: boolean }) {
  const { scope, epoch, session, api, queryClient } = useAccount();
  const { t, locale, rtl } = useAppearance();
  const theme = usePostFlowTheme();
  const router = useRouter();
  const focused = useIsFocused();
  const partition = member ? id : (turn.photoSourceTurnId ?? turn.id);
  const device = useMemo(() => new BusinessDeviceStore<PostDesignState>(scope, epoch, "post-design", partition), [scope, epoch, partition]);
  const series = member ? undefined : turn.postDesignIds;
  const [pageWidth, setPageWidth] = useState(292);
  const [design, setDesign] = useState(() => newPostDesign({ ideas: wantsPostIdeas(turn.message) }));
  const [restored, setRestored] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [modal, setModal] = useState<"preview" | "edit" | "schedule" | null>(null);
  const [schedule, setSchedule] = useState<string>();
  const [publication, setPublication] = useState<string>();
  const locked = useRef(false);
  const contentKey = [scope, "content", id];
  const content = useQuery({
    queryKey: contentKey,
    queryFn: () => api.contentItem(id),
    enabled: focused,
    refetchInterval: (query) => (!series && query.state.data?.status === "SCHEDULED" ? (publication ? 2500 : 30_000) : false)
  });
  const item = content.data;
  const attachedId = item?.mediaItems[0]?.mediaAssetId;
  const asset = useQuery({
    queryKey: [scope, "media-asset", attachedId],
    enabled: focused && !series && !!attachedId,
    queryFn: () => api.mediaAsset(attachedId ?? "")
  });
  const sameArtwork = (design.attachedId ?? null) === (attachedId ?? null);
  const ratio = sameArtwork ? design.artwork?.ratio : undefined;
  const localPreview = design.preview && sameArtwork ? postDesignFile(scope, design.preview) : null;
  const hasLocalChoices = !!(design.photo || design.style || design.font || design.ratio);
  const uri = localPreview?.exists ? localPreview.uri : design.stage === "preview" || !hasLocalChoices ? asset.data?.publicUrl : undefined;
  const previewRatio =
    localPreview?.exists && ratio ? postRatiosByValue[ratio] : asset.data?.width && asset.data.height ? asset.data.width / asset.data.height : 4 / 5;
  const editable = !!item && ["DRAFT", "IN_REVIEW"].includes(item.status);

  useEffect(() => {
    let live = true;
    void device
      .read()
      .then((saved) => {
        if (!live) return;
        if (saved) setDesign(saved);
        setRestored(true);
      })
      .catch(() => {
        if (live) setError(t("Couldn’t restore this design. Reopen the chat to try again.", "تعذّر استعادة التصميم. أعد فتح المحادثة للمحاولة."));
      });
    return () => {
      live = false;
    };
  }, [device]);

  function change(next: PostDesignState) {
    setDesign(next);
    void device.save(next).catch((problem) => setError(errorMessage(problem, t)));
  }
  function accept(saved: ContentRecord) {
    sessionController.assertEpoch(epoch);
    queryClient.setQueryData(contentKey, saved);
  }
  async function work(label: string, action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(label);
    setError("");
    try {
      sessionController.assertEpoch(epoch);
      await action();
    } catch (problem) {
      setError(errorMessage(problem, t));
      void content.refetch();
    } finally {
      locked.current = false;
      setBusy("");
    }
  }
  const rendered = useRef<{ artwork: PostArtwork; design: PostDesignState; result: Promise<{ base64Data: string }> } | null>(null);
  function artworkPreview(artwork: PostArtwork, next: PostDesignState) {
    const cached = rendered.current;
    if (cached?.artwork === artwork && cached.design === next) return cached.result;
    const result = renderLayers(artwork, next);
    rendered.current = { artwork, design: next, result };
    void result.catch(() => {
      if (rendered.current?.result === result) rendered.current = null;
    });
    return result;
  }
  async function renderLayers(artwork: PostArtwork, next: PostDesignState) {
    const photo = next.photo ? postDesignFile(scope, next.photo) : null;
    if (photo && !photo.exists) throw new LocalAppError(t("The original photo is missing from this device.", "الصورة الأصلية غير موجودة على هذا الجهاز."));
    const options = photo ? { source: { photoBase64: await photo.base64() } } : next.generatedPhoto ? { source: { mediaAssetId: next.generatedPhoto } } : {};
    const jpeg = await api.renderPostArtwork({ ...artwork, ...options });
    sessionController.assertEpoch(epoch);
    return jpeg;
  }
  async function renderAndSave(
    artwork: PostArtwork,
    caption: string,
    base: ContentRecord,
    next: PostDesignState,
    childStore?: BusinessDeviceStore<PostDesignState>
  ) {
    const jpeg = await artworkPreview(artwork, next);
    sessionController.assertEpoch(epoch);
    const filename = savePostJpeg(scope, jpeg.base64Data);
    try {
      const slot = base.mediaItems[0];
      if (!slot) throw new LocalAppError(t("The draft’s image slot is missing.", "موضع صورة المسودة غير موجود."));
      const asset = canPublishPostRatio(artwork.ratio)
        ? await api.uploadMedia({
            type: "IMAGE",
            filename: "markos-post.jpg",
            mimeType: "image/jpeg",
            base64Data: jpeg.base64Data
          })
        : null;
      const operations: ContentAuthoringOperation[] = [];
      if (caption !== base.caption) operations.push({ type: "updateContent", fields: { caption } });
      if (asset || slot.mediaAssetId)
        operations.push({
          type: "updateMediaItem",
          itemId: slot.id,
          fields: { mediaAssetId: asset?.id ?? null, aspectRatio: asset ? (artwork.ratio === "1:1" ? "SQUARE" : "PORTRAIT") : null }
        });
      const saved = operations.length ? await api.mutateContent(base.id, { expectedRevision: base.revision, operations }) : base;
      const { attachedId: _old, ...choices } = next;
      const updated: PostDesignState = {
        ...choices,
        stage: "preview",
        artwork,
        ratio: artwork.ratio,
        preview: filename,
        ...(asset ? { attachedId: asset.id } : {})
      };
      sessionController.assertEpoch(epoch);
      if (childStore) {
        queryClient.setQueryData([scope, "content", base.id], saved);
        await childStore.save(updated);
      } else {
        accept(saved);
        await device.save(updated);
        setDesign(updated);
      }
    } catch (problem) {
      removePostFile(scope, filename);
      throw problem;
    }
    removePostFile(scope, next.preview);
    void queryClient.invalidateQueries({ queryKey: [scope, "media"] });
  }

  function generate() {
    if (!item || (!editable && !series) || !design.style || !design.font || !design.ratio) return;
    const { style, font, ratio: chosenRatio } = design;
    void work(t("Preparing your preview", "نُعدّ معاينة منشورك"), async () => {
      if (series && design.photos) {
        const { photos, failedIds: _failed, photo: _photo, ...common } = design;
        const child = (key: string) => new BusinessDeviceStore<PostDesignState>(scope, epoch, "post-design", key);
        const failedIds = await preparePhotoPosts<string, ContentRecord>(
          series,
          photos,
          turn.message,
          context,
          { ...common, style, font, ratio: chosenRatio },
          locale === "ar",
          {
            load: (key) => {
              sessionController.assertEpoch(epoch);
              return api.contentItem(key);
            },
            hasPreview: async (key) => {
              const preview = (await child(key).read())?.preview;
              return !!preview && postDesignFile(scope, preview).exists;
            },
            ideate: (topic) => api.ideateContent({ topic, contentType: "POST" }),
            progress: (index) => setBusy(t(`Preparing post ${index + 1} of ${series.length}`, `نُعدّ المنشور ${index + 1} من ${series.length}`)),
            save: (row, photo, artwork, caption) => renderAndSave(artwork, caption, row, { ...common, photo }, child(row.id))
          }
        );
        sessionController.assertEpoch(epoch);
        const complete = { ...design, stage: "preview" as const, failedIds };
        await device.save(complete);
        setDesign(complete);
        return;
      }
      let base = item;
      if (design.artwork && design.preview) {
        await renderAndSave({ ...design.artwork, style, font, ratio: chosenRatio }, base.caption, base, design);
        return;
      }
      const topic = postBrief(turn.message, context, { ...design, style }, locale === "ar");
      const draft = base.caption
        ? { caption: base.caption, visualDirection: base.mediaItems[0]?.visualDirection }
        : await api.ideateContent({ topic, contentType: "POST" });
      let next = design;
      if (!next.photo && !next.generatedPhoto && draft.visualDirection && base.mediaItems[0]) {
        const slot = base.mediaItems[0];
        if (!slot.mediaAssetId) {
          base = await api.mutateContent(base.id, {
            expectedRevision: base.revision,
            operations: [
              {
                type: "updateMediaItem",
                itemId: slot.id,
                fields: { visualDirection: `Photographic background only, no letters or text. ${draft.visualDirection}`.slice(0, 900) }
              }
            ]
          });
          await api.generateContentImage(base.id, { expectedRevision: base.revision, contentMediaItemId: slot.id });
        }
        base = await api.contentItem(base.id);
        const background = base.mediaItems[0]?.mediaAssetId;
        if (background) {
          next = { ...next, generatedPhoto: background };
          await device.save(next);
          setDesign(next);
        }
      }
      await renderAndSave(
        {
          layout: design.layout ?? layoutForTemplate(design.template),
          ...(context.accent ? { accent: context.accent } : {}),
          style,
          font,
          ratio: chosenRatio,
          zoom: (design.page ?? 0) % 2 && design.layout === "edge" ? 1.25 : 1,
          strokes: [],
          ...postOverlayCopy(draft.caption)
        },
        draft.caption,
        base,
        next
      );
    });
  }

  function share() {
    void work(t("Preparing your share file", "نُجهّز الملف للمشاركة"), async () => {
      if (!uri) return;
      const bytes = localPreview?.exists
        ? await localPreview.bytes()
        : await fetch(uri).then(async (response) => {
            if (!response.ok) throw new LocalAppError(t("Couldn’t download the post. Try again.", "تعذّر تنزيل المنشور. حاول مجدداً."));
            return new Uint8Array(await response.arrayBuffer());
          });
      await shareFile(bytes, "markos-post.jpg", "image/jpeg", epoch, t("Share post", "مشاركة المنشور"));
    });
  }

  async function publishingTarget(revision: number) {
    const [readiness, live] = await Promise.all([api.publishReadiness(id), api.publishingLiveReadiness()]);
    const blocked = scheduleBlockers(readiness, live, revision)[0];
    if (blocked) throw new LocalAppError(readinessMessage(blocked, t));
    if (!readiness.connection.accountId || !readiness.connection.username)
      throw new LocalAppError(t("Check your connected Instagram account first.", "تحقّق من حساب إنستغرام المتصل أولاً."));
    return { account: readiness.connection.accountId, label: `@${readiness.connection.username}` };
  }
  function confirmPublish(at?: string) {
    if (!item || item.status !== "APPROVED") return;
    const revision = item.revision;
    if (at && Date.parse(at) <= Date.now()) {
      setError(t("Choose a time in the future.", "اختر وقتاً مستقبلياً."));
      return;
    }
    void work(t("Checking Instagram", "نتحقق من إنستغرام"), async () => {
      const target = await publishingTarget(revision);
      const time = at ? new Date(at).toLocaleString(locale, { timeZone: "Asia/Bahrain", dateStyle: "medium", timeStyle: "short" }) : null;
      Alert.alert(
        at ? t("Confirm schedule", "تأكيد الجدولة") : t("Publish now?", "النشر الآن؟"),
        time
          ? t(`Publish to ${target.label} on ${time} (Bahrain time)?`, `النشر إلى ${target.label} في ${time} (بتوقيت البحرين)؟`)
          : t(`Publish the reviewed post to ${target.label}?`, `نشر المنشور المعتمد إلى ${target.label}؟`),
        [
          { text: t("Cancel", "إلغاء"), style: "cancel" },
          {
            text: t("Confirm", "تأكيد"),
            onPress: () => {
              void work(t("Sending to Instagram", "إرسال إلى إنستغرام"), async () => {
                if ((await publishingTarget(revision)).account !== target.account)
                  throw new LocalAppError(
                    t("The Instagram account changed. Review the destination and try again.", "تغيّر حساب إنستغرام. راجع الوجهة وحاول مجدداً.")
                  );
                if (at) accept(await api.scheduleContent(id, at, revision));
                else {
                  await api.publishContentNow(id, revision);
                  setPublication("queued");
                  await content.refetch();
                }
                setModal(null);
                void queryClient.invalidateQueries({ queryKey: [scope, "calendar"] });
              });
            }
          }
        ]
      );
    });
  }

  if (!restored || content.isPending) return error ? <Notice error>{error}</Notice> : <Loading />;
  if (content.isError) return <Notice error>{errorMessage(content.error, t)}</Notice>;
  if (!item) return null;
  const showSet = series && (design.stage === "preview" || !design.photos?.length);
  const replies = postChoiceReplies(turn.message, context, design, locale === "ar");
  const step = uri ? "preview" : design.stage === "preview" ? "ratio" : design.stage;
  const showSavedPreview = step === "preview" && !!uri;
  const photoUri = design.photo ? postDesignFile(scope, design.photo).uri : null;
  const publishable = canPublishPostRatio(ratio) && !!attachedId && canScheduleContent(session.roles);
  const openEditor = () => {
    setError("");
    setModal("edit");
  };
  return (
    <View style={{ alignSelf: rtl ? "flex-end" : "flex-start", width: "100%", maxWidth: 390, gap: 10 }}>
      {!member && (
        <View style={{ gap: 12, marginBottom: 20 }}>
          <PostText muted typography="timestamp" style={{ alignSelf: "center", marginBottom: 18 }}>
            {new Date(turn.createdAt).toLocaleString(locale, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
          </PostText>
          {design.photos?.length ? (
            <View
              style={{
                alignSelf: rtl ? "flex-start" : "flex-end",
                flexDirection: rtl ? "row-reverse" : "row",
                flexWrap: "wrap",
                justifyContent: "flex-end",
                width: "100%",
                maxWidth: 272,
                gap: 12
              }}
            >
              {design.photos.map((name, index) => (
                <Image
                  key={name}
                  source={{ uri: postDesignFile(scope, name).uri }}
                  accessibilityLabel={t("Attached photo", "الصورة المرفقة") + " " + (index + 1)}
                  style={{ width: "47%", aspectRatio: 13 / 18, borderRadius: 24 }}
                />
              ))}
            </View>
          ) : photoUri ? (
            <Image
              accessibilityLabel={t("Attached photo", "الصورة المرفقة")}
              source={{ uri: photoUri }}
              resizeMode="cover"
              style={{ width: 130, height: 180, alignSelf: rtl ? "flex-start" : "flex-end", borderRadius: 24 }}
            />
          ) : null}
          <View style={{ maxWidth: 280, padding: 12, borderRadius: 16, backgroundColor: theme.user, alignSelf: rtl ? "flex-start" : "flex-end" }}>
            <PostText selectable typography="message" style={{ color: theme.userInk }}>
              {turn.message}
            </PostText>
          </View>
          {replies.map((reply) => (
            <Pressable
              key={reply.stage}
              disabled={!!busy || design.stage === "preview"}
              accessibilityRole={design.stage === "preview" ? "text" : "button"}
              onPress={() => change({ ...design, stage: reply.stage })}
              style={{ padding: 12, borderRadius: 16, backgroundColor: theme.user, alignSelf: rtl ? "flex-start" : "flex-end" }}
            >
              <PostText typography="message" style={{ color: theme.userInk }}>
                {reply.label}
              </PostText>
            </Pressable>
          ))}
        </View>
      )}
      {busy ? <TaskFeedback label={busy} /> : null}
      {series && showSet ? (
        <View style={{ gap: 12, width: "100%" }}>
          <PostText typography="message" style={{ marginHorizontal: 12, maxWidth: 280 }}>
            {t("Swipe through your posts. Edit or share each one separately.", "تصفّح المنشورات وعدّل أو شارك كل منشور على حدة.")}
          </PostText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            decelerationRate="fast"
            onLayout={({ nativeEvent }) => {
              const width = Math.floor(nativeEvent.layout.width);
              if (width > 0) setPageWidth(Math.min(width, 380));
            }}
            snapToInterval={pageWidth + 12}
            contentContainerStyle={{ gap: 12, alignItems: "flex-start", direction: rtl ? "rtl" : "ltr" }}
          >
            {series.map((key) => (
              <View key={key} style={{ width: pageWidth }}>
                {design.failedIds?.includes(key) ? (
                  <Notice error>{t("This preview couldn’t finish.", "تعذّر إكمال هذه المعاينة.")}</Notice>
                ) : (
                  <ChatPostDesign context={context} member turn={turn} id={key} />
                )}
              </View>
            ))}
          </ScrollView>
          {design.failedIds?.length ? (
            <Button label={t("Retry unfinished posts", "إعادة محاولة المنشورات غير المكتملة")} disabled={!!busy} onPress={generate} />
          ) : null}
        </View>
      ) : member && !uri && attachedId && (asset.isError || asset.isSuccess) ? (
        <TextAction label={t("Retry loading preview", "إعادة تحميل المعاينة")} onPress={() => void asset.refetch()} />
      ) : member && !uri ? (
        <PostText>
          {attachedId
            ? t("Loading preview…", "جارٍ تحميل المعاينة…")
            : t("Open the original device to finish or share this post.", "افتح الجهاز الأصلي لإكمال المنشور أو مشاركته.")}
        </PostText>
      ) : !showSavedPreview ? (
        <View style={{ gap: 40, opacity: busy ? 0.65 : 1 }} pointerEvents={busy ? "none" : "auto"}>
          {step === "ideas" ? (
            <>
              <PostText typography="question">{t("Choose a template idea", "اختر فكرة قالب")}</PostText>
              <TemplateChoices
                photo={photoUri}
                brief={turn.message}
                context={context}
                onSelect={(template, style) => change({ ...design, template, style, layout: layoutForTemplate(template), stage: "style" })}
              />
              <TextAction label={t("Design from my brief", "التصميم من وصفي")} onPress={() => change({ ...design, stage: "style" })} />
            </>
          ) : null}
          {step === "style" ? (
            <Picker
              title={t("What aesthetic do you like?", "أي أسلوب بصري تفضّل؟")}
              refresh={() => {
                const { style: _style, layout: _layout, ...rest } = design;
                change({ ...rest, stage: "style", page: ((design.page ?? 0) + 1) % 6 });
              }}
              label={t("Confirm", "تأكيد")}
              confirmed={false}
              disabled={!design.style}
              onConfirm={() => change({ ...design, stage: "font" })}
            >
              <StyleChoices
                template={design.template}
                value={design.style}
                context={context}
                page={design.page}
                brief={turn.message}
                photo={photoUri}
                onSelect={(style, layout) => change({ ...design, style, layout, stage: "style" })}
              />
            </Picker>
          ) : null}
          {step === "font" ? (
            <Picker
              title={t("Which font do you prefer?", "أي خط تفضّل؟")}
              refresh={() => change({ ...design, font: postFonts[(postFonts.indexOf(design.font ?? "compact") + 1) % 3]!, stage: "font" })}
              label={t("Confirm", "تأكيد")}
              confirmed={false}
              disabled={!design.font}
              onConfirm={() => change({ ...design, stage: "ratio" })}
            >
              <FontChoices value={design.font} onSelect={(font) => change({ ...design, font, stage: "font" })} />
            </Picker>
          ) : null}
          {step === "ratio" ? (
            <>
              <Picker
                title={t("Choose a format for your post", "اختر مقاس المنشور")}
                refresh={() => change({ ...design, ratio: postRatios[(postRatios.indexOf(design.ratio ?? "1:1") + 1) % 3]! })}
                label={series ? t(`Preview ${series.length} posts`, `معاينة ${series.length} منشورات`) : t("Generate preview", "إنشاء المعاينة")}
                disabled={!design.ratio || !editable}
                onConfirm={generate}
              >
                <RatioChoices value={design.ratio} onSelect={(ratio) => change({ ...design, ratio })} />
              </Picker>
            </>
          ) : null}
        </View>
      ) : (
        <>
          {!member && (
            <PostText typography="message" style={{ marginHorizontal: 12, marginBottom: 12, maxWidth: 280 }}>
              {t("Here’s your post preview. Let me know if you’d like any adjustments.", "إليك معاينة منشورك. أخبرني إن رغبت في أي تعديلات.")}
            </PostText>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("Open full post preview", "فتح معاينة المنشور كاملة")}
            onPress={() => setModal("preview")}
          >
            <Image
              source={{ uri }}
              resizeMode="contain"
              style={{ width: member ? "100%" : "86%", maxWidth: 294, aspectRatio: previewRatio, borderRadius: 14, backgroundColor: theme.card }}
            />
          </Pressable>
          {item.caption ? (
            <PostText variant="meta" numberOfLines={2} selectable>
              {item.caption}
            </PostText>
          ) : null}
          <View style={{ flexDirection: rtl ? "row-reverse" : "row", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            {editable && sameArtwork && design.artwork ? <TextAction icon={Pencil} disabled={!!busy} label={t("Edit", "تعديل")} onPress={openEditor} /> : null}
            <TextAction icon={Share2} disabled={!!busy} label={t("Share", "مشاركة")} onPress={share} />
          </View>
          {ratio === "3:4" ? (
            <PostText variant="meta" muted>
              {t("Share this 3:4 post manually. Choose 4:5 or 1:1 to publish with MARKOS.", "شارك منشور ٣:٤ يدوياً. اختر ٤:٥ أو ١:١ للنشر عبر ماركوس.")}
            </PostText>
          ) : null}
          {publishable && editable ? (
            <Button
              secondary
              disabled={!!busy || !item.caption.trim()}
              label={t("Mark ready", "اعتماد")}
              onPress={() => {
                void work(t("Saving your approval", "نحفظ موافقتك"), async () => accept(await api.updateContentStatus(id, "APPROVED", item.revision)));
              }}
            />
          ) : null}
          {publishable && item.status === "APPROVED" ? (
            <View style={{ gap: 8 }}>
              <Button disabled={!!busy} label={t("Publish with MARKOS", "النشر عبر ماركوس")} onPress={() => confirmPublish()} />
              <TextAction icon={CalendarDays} disabled={!!busy} label={t("Schedule", "جدولة")} onPress={() => setModal("schedule")} />
              {design.artwork ? (
                <TextAction
                  disabled={!!busy}
                  label={t("Return to draft to edit", "العودة إلى المسودة للتعديل")}
                  onPress={() => {
                    void work(t("Reopening your draft", "نُعيد فتح المسودة"), async () => {
                      accept(await api.updateContentStatus(id, "DRAFT", item.revision));
                      openEditor();
                    });
                  }}
                />
              ) : null}
            </View>
          ) : null}
          {item.status === "SCHEDULED" ? (
            <PostText variant="meta">
              {publication
                ? t("Publishing queued. Waiting for Instagram.", "النشر في قائمة الانتظار. ننتظر إنستغرام.")
                : item.scheduledAt
                  ? new Date(item.scheduledAt).toLocaleString(locale, { timeZone: "Asia/Bahrain", dateStyle: "medium", timeStyle: "short" })
                  : t("Scheduled", "مجدول")}
            </PostText>
          ) : null}
          {item.status === "PUBLISHED" ? <PostText variant="label">{t("Published on Instagram", "تم النشر على إنستغرام")}</PostText> : null}
          {item.status === "FAILED" ? (
            <>
              <Notice error>{t("Instagram couldn’t publish this post.", "تعذّر النشر على إنستغرام.")}</Notice>
              <TextAction
                label={t("Check publishing status", "التحقّق من حالة النشر")}
                onPress={() => router.push({ pathname: "/content/publication", params: { id } })}
              />
            </>
          ) : null}
        </>
      )}
      {error && modal !== "edit" && modal !== "schedule" ? <Notice error>{error}</Notice> : null}
      {modal === "edit" && uri && sameArtwork && design.artwork ? (
        <PostEditor
          preview={(artwork) => artworkPreview(artwork, design)}
          initial={design.artwork}
          caption={item.caption}
          uri={uri}
          busy={!!busy}
          error={error}
          onClose={() => setModal(null)}
          onSave={(artwork, caption) => {
            void work(t("Applying your edits", "نُطبّق تعديلاتك"), async () => {
              await renderAndSave(artwork, caption, item, design);
              setModal(null);
            });
          }}
        />
      ) : null}
      {modal === "preview" && uri ? (
        <Modal visible animationType="fade" onRequestClose={() => setModal(null)}>
          <View style={{ flex: 1, paddingTop: 58, paddingHorizontal: 18, backgroundColor: "#202020" }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("Close preview", "إغلاق المعاينة")}
              onPress={() => setModal(null)}
              style={{ padding: 12, alignSelf: "flex-end" }}
            >
              <X color="white" size={22} />
            </Pressable>
            <ScrollView contentContainerStyle={{ gap: 16, alignSelf: "center", width: "100%", maxWidth: 920, paddingBottom: 52 }}>
              <Image source={{ uri }} resizeMode="contain" style={{ width: "100%", aspectRatio: previewRatio, borderRadius: 12 }} />
              {item.caption ? (
                <PostText selectable style={{ color: "white" }}>
                  {item.caption}
                </PostText>
              ) : null}
            </ScrollView>
          </View>
        </Modal>
      ) : null}
      {modal === "schedule" ? (
        <Sheet
          visible
          title={t("Schedule post", "جدولة المنشور")}
          onClose={() => {
            if (!busy) setModal(null);
          }}
        >
          <PlannedTime {...(schedule ? { value: schedule } : {})} disabled={!!busy} change={setSchedule} purpose="schedule" />
          {error ? <Notice error>{error}</Notice> : null}
          <Button
            disabled={!schedule || !!busy}
            label={t("Review schedule", "مراجعة الموعد")}
            onPress={() => {
              if (schedule) confirmPublish(schedule);
            }}
          />
        </Sheet>
      ) : null}
    </View>
  );
}
