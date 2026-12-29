"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, CalendarDays, Check, ChevronLeft, ChevronRight, Download, Maximize2, Pencil, Share2 } from "lucide-react";
import {
  postChoiceReplies,
  preparePhotoPosts,
  canPublishPostRatio,
  postFonts,
  postOverlayCopy,
  postRatios,
  postDirections,
  postBrief,
  layoutForTemplate,
  type DesignContext,
  type PostTemplate,
  recommendPostTemplates,
  wantsPostIdeas,
  type ContentAuthoringOperation,
  type ContentRecord,
  type Locale,
  type PostArtwork,
  type WorkspaceAssistantTurn
} from "@markos/shared-types";
import { useMarkosClient } from "./browser-session";
import { bahrainInputValue, revisionNotice } from "./content-studio-draft-state";
import { PublishTimeFields } from "./publish-time-fields";
import { PostDesignEditor, type TranslatePost } from "./post-design-editor";
import { postJpeg, readPostDesign, readPostPhoto, savePostDesign, type DesktopPostDesign } from "./post-design-storage";
import { TaskFeedback } from "./task-feedback";
import { useModalDialog } from "./use-modal-dialog";

/* Browser-local previews use object URLs. */
/* eslint-disable @next/next/no-img-element */

export function TemplateFace({
  template,
  context,
  photo,
  label
}: {
  label: string;
  template: PostTemplate;
  context: DesignContext;
  photo: string | null | undefined;
}) {
  return (
    <span
      aria-hidden="true"
      className="choice-face template-face"
      data-layout={layoutForTemplate(template.id)}
      style={{ "--brand": context.accent ?? "#fff" } as React.CSSProperties}
    >
      <img src={photo ?? "/markos-post/post-style-" + template.style + ".jpg"} alt="" />
      <span>
        <small>{context.name}</small>
        <strong>{label}</strong>
      </span>
    </span>
  );
}
const ignoredScheduleReasons = new Set(["CONTENT_NOT_SCHEDULED", "SCHEDULE_TIME_NOT_IN_FUTURE"]);
const ratios = { "1:1": ["Square", "مربّع"], "4:5": ["Portrait", "عمودي"], "3:4": ["Tall", "طويل"] } as const;

const fonts = { regular: ["Regular", "عادي"], bold: ["Bold", "عريض"], compact: ["Compact", "مضغوط"] } as const;
const usesSystemShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function";
type PostDestination = { id: string; label: string };

export function usePostImage(photo: Blob | undefined) {
  const [state, setState] = useState<{ photo: Blob; url: string }>();
  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setState({ photo, url });
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  return state?.photo === photo ? state?.url : undefined;
}

export function ChatPostDesign({
  member = false,
  context,
  turn,
  id,
  storageKey,
  locale,
  t
}: {
  member?: boolean;
  context: DesignContext;
  turn: WorkspaceAssistantTurn;
  id: string;
  storageKey: string;
  locale: Locale;
  t: TranslatePost;
}) {
  const api = useMarkosClient(locale);
  const [round, refresh] = useState(0);
  const stageEnd = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const observeTrack = useCallback((node: HTMLDivElement | null) => {
    track.current = node;
    if (!node) return;
    function measure() {
      if (!node) return;
      const distance = Math.abs(node.scrollLeft);
      const start = distance < 2;
      const end = node.scrollWidth - node.clientWidth - distance < 2;
      setEdges((previous) => (previous.start === start && previous.end === end ? previous : { start, end }));
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    node.addEventListener("scroll", measure);
    measure();
    return () => {
      observer.disconnect();
      node.removeEventListener("scroll", measure);
      track.current = null;
    };
  }, []);
  function moveTrack(delta: number) {
    const node = track.current;
    if (!node?.firstElementChild) return;
    const step = node.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(node).columnGap);
    node.scrollBy({
      left: (locale === "ar" ? -1 : 1) * step * delta,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  }
  const reveal = useRef(false);
  const [imageFailure, setImageFailure] = useState(false);
  const [imageRetry, retryImage] = useState(0);
  const [design, setDesign] = useState<DesktopPostDesign>({ stage: wantsPostIdeas(turn.message) ? "ideas" : "style" });
  const series = !member ? turn.postDesignIds : undefined;
  const showSet = !!series && (design.stage === "preview" || !design.photos?.length);
  const replies = postChoiceReplies(turn.message, context, design, locale === "ar");
  const choices = postDirections(turn.message, context, design.page, design.template);
  const templates = recommendPostTemplates(turn.message, 3, context, round);
  const [item, setItem] = useState<ContentRecord>();
  const [asset, setAsset] = useState<{ id: string; url: string; blob?: Blob }>();
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [modal, setModal] = useState<"preview" | "edit" | "publish" | "schedule" | null>(null);
  const locked = useRef(false);
  const attached = item?.mediaItems[0]?.mediaAssetId ?? null;
  const editable = item?.status === "DRAFT" || item?.status === "IN_REVIEW";
  const localPreview = design.attachedId === attached ? design.preview : undefined;
  const previewUrl = usePostImage(localPreview);
  const sourceUrl = usePostImage(design.photo);
  const finished = design.stage === "preview" || (!design.style && !design.photo && !design.generatedPhoto);
  const currentAsset = asset?.id === attached ? asset : undefined;
  const src = finished ? (previewUrl ?? currentAsset?.url) : undefined;

  useEffect(() => {
    let current = true;
    Promise.all([readPostDesign(storageKey), api.contentItem(id)])
      .then(([savedDesign, savedItem]) => {
        if (!current) return;
        if (savedDesign) setDesign(savedDesign);
        setItem(savedItem);
        setLoaded(true);
      })
      .catch(() => {
        if (current) setError(t("Couldn’t load this post. Reopen the chat to try again.", "تعذّر تحميل المنشور. أعد فتح المحادثة للمحاولة."));
      });
    return () => {
      current = false;
    };
  }, [api, id, storageKey, t]);

  useEffect(() => {
    if (series || !attached || localPreview || !finished) return;
    const controller = new AbortController();
    setImageFailure(false);
    void api
      .mediaAsset(attached)
      .then(async (media) => {
        if (controller.signal.aborted) return;
        if (!media.publicUrl) {
          setImageFailure(true);
          return;
        }
        setAsset({ id: attached, url: media.publicUrl });
        if (!usesSystemShare()) return;
        const response = await fetch(media.publicUrl, { signal: controller.signal }).catch(() => null);
        if (!response?.ok) return;
        const blob = await response.blob();
        if (!controller.signal.aborted) setAsset({ id: attached, url: media.publicUrl, blob });
      })
      .catch(() => {
        if (!controller.signal.aborted) setImageFailure(true);
      });
    return () => controller.abort();
  }, [api, attached, finished, localPreview, series, imageRetry]);

  useEffect(() => {
    if (series || item?.status !== "SCHEDULED") return;
    let current = true;
    const timer = setInterval(() => {
      if (!document.hidden)
        void api
          .contentItem(id)
          .then((saved) => {
            if (current) setItem(saved);
          })
          .catch(() => {});
    }, 4000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [api, id, item?.status, series]);

  async function remember(next: DesktopPostDesign) {
    await savePostDesign(storageKey, next);
    setDesign(next);
  }
  async function work(label: string, action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(label);
    setError("");
    try {
      await action();
    } catch (problem) {
      setError(problem instanceof Error && problem.message ? problem.message : t("Couldn’t finish. Please try again.", "تعذّر إكمال العملية. حاول مجدداً."));
      void api
        .contentItem(id)
        .then(setItem)
        .catch(() => {});
    } finally {
      locked.current = false;
      setBusy("");
    }
  }
  const change = (next: DesktopPostDesign) =>
    void work("", async () => {
      await remember(next);
      if (design.stage !== next.stage) requestAnimationFrame(() => stageEnd.current?.scrollIntoView({ block: "nearest" }));
    });

  const rendered = useRef<{ artwork: PostArtwork; design: DesktopPostDesign; result: Promise<{ base64Data: string }> } | null>(null);
  function artworkPreview(artwork: PostArtwork, next: DesktopPostDesign) {
    const cached = rendered.current;
    if (cached?.artwork === artwork && cached.design === next) return cached.result;
    const result = renderLayers(artwork, next);
    rendered.current = { artwork, design: next, result };
    void result.catch(() => {
      if (rendered.current?.result === result) rendered.current = null;
    });
    return result;
  }
  async function renderLayers(artwork: PostArtwork, next: DesktopPostDesign) {
    const source = next.photo ? { photoBase64: await readPostPhoto(next.photo) } : next.generatedPhoto ? { mediaAssetId: next.generatedPhoto } : undefined;
    const jpeg = await api.renderPostArtwork({ ...artwork, ...(source ? { source } : {}) });
    return jpeg;
  }
  async function render(artwork: PostArtwork, caption: string, base: ContentRecord, next: DesktopPostDesign, childKey?: string) {
    const slot = base.mediaItems[0];
    if (!slot) throw new Error(t("The draft’s image slot is missing.", "موضع صورة المسودة غير موجود."));
    const jpeg = await artworkPreview(artwork, next);
    const preview = postJpeg(jpeg.base64Data);
    const uploaded = canPublishPostRatio(artwork.ratio)
      ? await api.uploadMedia({
          type: "IMAGE",
          filename: "markos-post.jpg",
          mimeType: "image/jpeg",
          base64Data: jpeg.base64Data
        })
      : null;
    const operations: ContentAuthoringOperation[] = [];
    if (caption !== base.caption) operations.push({ type: "updateContent", fields: { caption } });
    if (uploaded || slot.mediaAssetId)
      operations.push({
        type: "updateMediaItem",
        itemId: slot.id,
        fields: { mediaAssetId: uploaded?.id ?? null, aspectRatio: uploaded ? (artwork.ratio === "1:1" ? "SQUARE" : "PORTRAIT") : null }
      });
    const saved = operations.length ? await api.mutateContent(base.id, { expectedRevision: base.revision, operations }) : base;
    const updated: DesktopPostDesign = { ...next, stage: "preview", artwork, ratio: artwork.ratio, preview, attachedId: uploaded?.id ?? null };
    if (childKey) {
      await savePostDesign(childKey, updated);
      return;
    }
    // Keep the previous preview intact until the new media and its editable layers
    // are both available. A partial update would start an unnecessary asset fetch.
    await savePostDesign(storageKey, updated);
    setItem(saved);
    setDesign(updated);
    setImageFailure(false);
  }

  function generate() {
    if ((!editable && !series) || !item || !design.style || !design.font || !design.ratio) return;
    const { style, font, ratio } = design;
    void work(t("Preparing your preview", "نُعدّ معاينة منشورك"), async () => {
      if (series && design.photos) {
        const { photos, failedIds: _failed, photo: _photo, photoName: _name, ...common } = design;
        const failedIds = await preparePhotoPosts<File, ContentRecord>(
          series,
          photos,
          turn.message,
          context,
          { ...common, style, font, ratio },
          locale === "ar",
          {
            load: (key) => api.contentItem(key),
            hasPreview: async (key) => !!(await readPostDesign(storageKey + ":" + key))?.preview,
            ideate: (topic) => api.ideateContent({ topic, contentType: "POST" }),
            progress: (index) => setBusy(t(`Preparing post ${index + 1} of ${series.length}`, `نُعدّ المنشور ${index + 1} من ${series.length}`)),
            save: (row, photo, artwork, caption) => render(artwork, caption, row, { ...common, photo, photoName: photo.name }, storageKey + ":" + row.id)
          }
        );
        await remember({ ...design, failedIds, stage: "preview" });
        reveal.current = true;
        return;
      }
      let base = item;
      let next = design;
      const topic = postBrief(turn.message, context, { ...design, style }, locale === "ar");
      const draft = base.caption
        ? { caption: base.caption, visualDirection: base.mediaItems[0]?.visualDirection }
        : await api.ideateContent({ topic, contentType: "POST" });
      const slot = base.mediaItems[0];
      if (!next.photo && !next.generatedPhoto && draft.visualDirection && slot) {
        if (!slot.mediaAssetId) {
          base = await api.mutateContent(id, {
            expectedRevision: base.revision,
            operations: [
              {
                type: "updateMediaItem",
                itemId: slot.id,
                fields: { visualDirection: `Photographic background only, no letters or text. ${draft.visualDirection}`.slice(0, 900) }
              }
            ]
          });
          setItem(base);
          await api.generateContentImage(id, { expectedRevision: base.revision, contentMediaItemId: slot.id });
        }
        base = await api.contentItem(id);
        const generatedPhoto = base.mediaItems[0]?.mediaAssetId;
        if (generatedPhoto) {
          next = { ...next, generatedPhoto };
          await remember(next);
        }
      }
      await render(
        {
          ...postOverlayCopy(draft.caption),
          layout: design.layout ?? layoutForTemplate(design.template),
          ...(context.accent ? { accent: context.accent } : {}),
          style,
          font,
          ratio,
          strokes: [],
          zoom: (design.page ?? 0) % 2 && design.layout === "edge" ? 1.25 : 1
        },
        draft.caption,
        base,
        next
      );
    });
  }

  function share() {
    const blob = localPreview ?? currentAsset?.blob;
    if (blob && usesSystemShare()) {
      const files = [new File([blob], "markos-post.jpg", { type: "image/jpeg" })];
      if (navigator.canShare({ files })) {
        void navigator.share({ files, title: t("Share post", "مشاركة المنشور") }).catch((problem) => {
          if (problem instanceof Error && problem.name === "AbortError") return;
          setError(t("Sharing wasn’t available. Use Download to save the image.", "المشاركة غير متاحة. استخدم التنزيل لحفظ الصورة."));
        });
      }
    }
  }
  useEffect(() => {
    if (!showSet || !track.current || !reveal.current) return;
    const observer = new ResizeObserver(() => {
      if (reveal.current && (track.current?.offsetHeight ?? 0) > 210) {
        reveal.current = false;
        track.current?.scrollIntoView({ block: "center" });
        observer.disconnect();
      }
    });
    observer.observe(track.current);
    return () => observer.disconnect();
  }, [showSet, busy]);
  const file = localPreview ?? currentAsset?.blob;
  const canShareFile = !!file && usesSystemShare() && navigator.canShare({ files: [new File([file], "markos-post.jpg", { type: "image/jpeg" })] });
  const hasLayers = !!design.artwork && design.attachedId === attached;
  const publishable = !!attached && (canPublishPostRatio(design.artwork?.ratio) || !hasLayers);

  if (!loaded || !item)
    return error ? (
      <p role="alert" className="workspace-chat-error">
        {error}
      </p>
    ) : (
      <TaskFeedback label={t("Opening your design", "نفتح تصميمك")} locale={locale} />
    );

  return (
    <div className="post-chat-result" dir={locale === "ar" ? "rtl" : "ltr"}>
      {!member && (
        <div className="post-chat-request">
          <time dateTime={turn.createdAt}>
            {new Date(turn.createdAt).toLocaleString(locale, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
          </time>
          {design.photos?.length ? (
            <div className="post-source-grid">
              {design.photos.map((photo, index) => (
                <SourcePhoto key={index} file={photo} />
              ))}
            </div>
          ) : sourceUrl ? (
            <img className="post-chat-source" src={sourceUrl} alt={design.photoName ?? t("Reference photo", "الصورة المرجعية")} />
          ) : null}
          <p className="workspace-chat-user" dir="auto">
            {turn.message}
          </p>
          {replies.map((reply) =>
            design.stage === "preview" ? (
              <span key={reply.stage} className="workspace-chat-user">
                {reply.label}
              </span>
            ) : (
              <button
                key={reply.stage}
                type="button"
                className="workspace-chat-user"
                disabled={!!busy}
                onClick={() => change({ ...design, stage: reply.stage })}
              >
                {reply.label}
              </button>
            )
          )}
        </div>
      )}
      {series && showSet ? (
        <section className="post-set">
          <div className="post-set-heading">
            <p>{t("Edit or share each post separately.", "عدّل أو شارك كل منشور على حدة.")}</p>
            {!(edges.start && edges.end) && (
              <>
                <button disabled={edges.start} aria-label={t("Previous post", "المنشور السابق")} onClick={() => moveTrack(-1)}>
                  <ChevronLeft size={18} />
                </button>
                <button disabled={edges.end} aria-label={t("Next post", "المنشور التالي")} onClick={() => moveTrack(1)}>
                  <ChevronRight size={18} />
                </button>
              </>
            )}
          </div>
          <div ref={observeTrack} className="post-set-track" tabIndex={0} role="region" aria-label={t("Post previews", "معاينات المنشورات")}>
            {series.map((key, index) => (
              <section className="post-set-page" key={key} aria-label={t(`Post ${index + 1}`, `المنشور ${index + 1}`)}>
                {design.failedIds?.includes(key) ? (
                  <p>{t("This preview couldn’t finish.", "تعذّر إكمال هذه المعاينة.")}</p>
                ) : (
                  <ChatPostDesign context={context} member turn={turn} id={key} storageKey={storageKey + ":" + key} locale={locale} t={t} />
                )}
              </section>
            ))}
          </div>
          {design.failedIds?.length ? (
            <button className="post-design-primary" disabled={!!busy} onClick={generate}>
              {t("Retry unfinished posts", "إعادة محاولة المنشورات غير المكتملة")}
            </button>
          ) : null}
        </section>
      ) : imageFailure && attached ? (
        <button
          className="post-design-link"
          onClick={() => {
            setImageFailure(false);
            retryImage((n) => n + 1);
          }}
        >
          {t("Retry loading preview", "إعادة تحميل المعاينة")}
        </button>
      ) : member && !src ? (
        <p>
          {attached
            ? t("Loading preview…", "جارٍ تحميل المعاينة…")
            : t("Open the original device to finish or share this post.", "افتح الجهاز الأصلي لإكمال المنشور أو مشاركته.")}
        </p>
      ) : src ? (
        <article className="post-chat-preview">
          {!member && <p>{t("Here’s your post preview. Let me know if you’d like any adjustments.", "إليك معاينة منشورك. أخبرني إن رغبت في أي تعديلات.")}</p>}
          <button
            className="post-preview-open"
            aria-label={t("Open full post preview", "فتح المعاينة الكاملة للمنشور")}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setModal("preview");
            }}
          >
            <img src={src} onError={() => setImageFailure(true)} alt={t("Post artwork", "تصميم المنشور")} />
            <span aria-hidden>
              <Maximize2 size={17} />
            </span>
          </button>

          {item.caption ? (
            <details className="post-preview-caption">
              <summary>{t("Instagram caption", "وصف إنستغرام")}</summary>
              <p dir="auto">{item.caption}</p>
            </details>
          ) : null}
          <div className="post-inline-actions">
            {editable && hasLayers ? (
              <button disabled={!!busy} onClick={() => setModal("edit")}>
                <Pencil size={16} />
                {t("Edit", "تعديل")}
              </button>
            ) : null}
            {canShareFile ? (
              <button onClick={share}>
                <Share2 size={16} />
                {t("Share", "مشاركة")}
              </button>
            ) : null}
            <a href={src} download="markos-post.jpg" target={src.startsWith("blob:") ? undefined : "_blank"} rel="noreferrer">
              <Download size={16} />
              {t("Download", "تنزيل")}
            </a>
          </div>
          {!publishable ? (
            <small>
              {t(
                "3:4 is available for manual sharing. Use 4:5 or 1:1 to publish with MARKOS.",
                "المقاس ٣:٤ للمشاركة اليدوية. استخدم ٤:٥ أو ١:١ للنشر عبر ماركوس."
              )}
            </small>
          ) : null}
          {publishable && editable ? (
            <button
              className="post-design-primary"
              disabled={!!busy || !item.caption.trim()}
              onClick={() =>
                void work(t("Saving your approval", "نحفظ موافقتك"), async () => setItem(await api.updateContentStatus(id, "APPROVED", item.revision)))
              }
            >
              <Check size={17} />
              {t("Mark ready", "اعتماد المنشور")}
            </button>
          ) : null}
          {publishable && item.status === "APPROVED" ? (
            <div className="post-inline-actions">
              <button
                className="post-design-primary"
                disabled={!!busy}
                onClick={() => {
                  setError("");
                  setModal("publish");
                }}
              >
                {t("Publish with MARKOS", "النشر عبر ماركوس")}
              </button>
              <button
                disabled={!!busy}
                onClick={() => {
                  setError("");
                  setModal("schedule");
                }}
              >
                <CalendarDays size={16} />
                {t("Schedule", "جدولة")}
              </button>
            </div>
          ) : null}
          {item.status === "APPROVED" && hasLayers ? (
            <button
              className="post-design-link"
              disabled={!!busy}
              onClick={() =>
                void work(t("Reopening your draft", "نُعيد فتح المسودة"), async () => {
                  setItem(await api.updateContentStatus(id, "DRAFT", item.revision));
                  setModal("edit");
                })
              }
            >
              {t("Return to draft to edit", "العودة إلى المسودة للتعديل")}
            </button>
          ) : null}
          {item.status === "SCHEDULED" ? (
            <p>
              {item.scheduledAt
                ? t("Scheduled", "مجدول") + " · " + formatPostTime(item.scheduledAt, locale)
                : t("Queued for publishing", "في قائمة انتظار النشر")}
            </p>
          ) : null}
          {item.status === "PUBLISHED" ? <p>{t("Published on Instagram", "تم النشر على إنستغرام")}</p> : null}
          {item.status === "FAILED" ? <p role="alert">{t("Instagram couldn’t publish this post.", "تعذّر النشر على إنستغرام.")}</p> : null}
          <a className="post-design-link" href={`/${locale}/app/content-studio?item=${id}`}>
            {t("Open draft in Create", "فتح المسودة في الإنشاء")} <ArrowUpRight size={14} />
          </a>
        </article>
      ) : design.stage === "preview" || !editable || (!!attached && finished) ? (
        <a className="post-design-link" href={`/${locale}/app/content-studio?item=${id}`}>
          {t("Open draft in Create", "فتح المسودة في الإنشاء")} <ArrowUpRight size={14} />
        </a>
      ) : design.stage === "ideas" ? (
        <fieldset className="post-choice-card" disabled={!!busy}>
          <div className="picker-heading">
            {t("Choose a template idea", "اختر فكرة قالب")}
            <button type="button" aria-label={t("More templates", "قوالب أخرى")} onClick={() => refresh(round + 1)} />
          </div>
          <div className="post-choice-grid">
            {templates.map((template) => (
              <button
                key={template.id}
                onClick={() => change({ ...design, template: template.id, style: template.style, layout: layoutForTemplate(template.id), stage: "style" })}
              >
                <TemplateFace label={t(template.en, template.ar)} context={context} template={template} photo={sourceUrl} />
                {t(template.en, template.ar)}
              </button>
            ))}
          </div>
          <button className="post-design-primary" onClick={() => change({ ...design, stage: "style" })}>
            {t("Choose a style directly", "اختر نمطاً مباشرة")}
          </button>
        </fieldset>
      ) : (
        <div className="post-picker-stack">
          {design.stage === "style" ? (
            <fieldset className="post-choice-card" disabled={!!busy}>
              <div className="picker-heading">
                {t("What aesthetic do you like?", "أي أسلوب بصري تفضّل؟")}
                <button
                  type="button"
                  aria-label={t("More styles", "أنماط أخرى")}
                  onClick={() => {
                    const { style: _style, layout: _layout, ...rest } = design;
                    change({ ...rest, stage: "style", page: ((design.page ?? 0) + 1) % 6 });
                  }}
                />
              </div>
              <div className="post-choice-grid">
                {choices.map(({ style, layout, en, ar }) => (
                  <button
                    key={style + (design.page ?? 0)}
                    aria-label={t(en, ar)}
                    aria-pressed={design.style === style}
                    onClick={() => change({ ...design, style, layout, stage: "style" })}
                  >
                    <span
                      className="choice-face"
                      data-layout={layout}
                      data-close={(design.page ?? 0) % 2 === 1 && layout === "edge"}
                      style={{ "--brand": context.accent ?? "#fff" } as React.CSSProperties}
                    >
                      <img src={sourceUrl ?? "/markos-post/post-style-" + style + ".jpg"} alt="" />
                      <span>{context.name}</span>
                    </span>
                    <span>{t(en, ar)}</span>
                  </button>
                ))}
              </div>
              <button
                className="post-design-primary"
                aria-label={t("Confirm style", "تأكيد النمط")}
                disabled={!design.style}
                onClick={() => change({ ...design, stage: "font" })}
              >
                {design.stage === "style" ? t("Confirm", "تأكيد") : t("Confirmed", "تم التأكيد")}
              </button>
            </fieldset>
          ) : null}
          {design.stage === "font" ? (
            <fieldset className="post-choice-card" disabled={!!busy}>
              <div className="picker-heading">
                {t("Which font do you prefer?", "أي خط تفضّل؟")}
                <button
                  type="button"
                  aria-label={t("Try another font", "جرّب خطاً آخر")}
                  onClick={() => change({ ...design, font: postFonts[(postFonts.indexOf(design.font ?? "compact") + 1) % 3]!, stage: "font" })}
                />
              </div>
              <div className="post-choice-grid">
                {postFonts.map((font) => (
                  <button key={font} aria-pressed={design.font === font} onClick={() => change({ ...design, font, stage: "font" })}>
                    <span className={"choice-face post-font-sample post-font-" + font} lang="ar">
                      مرحباً
                    </span>
                    <span>{t(fonts[font][0], fonts[font][1])}</span>
                  </button>
                ))}
              </div>
              <button
                className="post-design-primary"
                aria-label={t("Confirm font", "تأكيد الخط")}
                disabled={!design.font}
                onClick={() => change({ ...design, stage: "ratio" })}
              >
                {design.stage === "font" ? t("Confirm", "تأكيد") : t("Confirmed", "تم التأكيد")}
              </button>
            </fieldset>
          ) : null}
          {design.stage === "ratio" ? (
            <fieldset className="post-choice-card" disabled={!!busy}>
              <div className="picker-heading">
                {t("Choose a format for your post", "اختر تنسيق المنشور")}
                <button
                  type="button"
                  aria-label={t("Try another format", "جرّب مقاساً آخر")}
                  onClick={() => change({ ...design, ratio: postRatios[(postRatios.indexOf(design.ratio ?? "1:1") + 1) % 3]! })}
                />
              </div>
              <div className="post-choice-grid">
                {postRatios.map((ratio) => (
                  <button key={ratio} aria-pressed={design.ratio === ratio} onClick={() => change({ ...design, ratio })}>
                    <span className="choice-face post-ratio-sample">
                      <span className="post-format-icon" data-ratio={ratio} />
                      <b dir="ltr">{ratio}</b>
                    </span>
                    <span>{t(ratios[ratio][0], ratios[ratio][1])}</span>
                  </button>
                ))}
              </div>
              <button className="post-design-primary" disabled={!design.ratio || !!busy} onClick={generate}>
                {series ? t(`Preview ${series.length} posts`, `معاينة ${series.length} منشورات`) : t("Generate preview", "إنشاء المعاينة")}
              </button>
            </fieldset>
          ) : null}
        </div>
      )}
      <div ref={stageEnd} className="post-step-end" />
      {busy ? <TaskFeedback label={busy} locale={locale} /> : null}
      {error && modal !== "edit" ? (
        <p role="alert" className="workspace-chat-error">
          {error}
        </p>
      ) : null}
      {src && (modal === "preview" || modal === "edit") ? (
        <PostDesignEditor
          preview={(artwork) => artworkPreview(artwork, design)}
          key={modal}
          src={src}
          caption={item.caption}
          {...(modal === "edit" && design.artwork ? { artwork: design.artwork } : {})}
          busy={!!busy}
          error={error}
          close={() => {
            setError("");
            setModal(null);
          }}
          t={t}
          save={(artwork, caption) =>
            void work(t("Applying your edits", "نُطبّق تعديلاتك"), async () => {
              await render(artwork, caption, item, design);
              setModal(null);
            })
          }
        />
      ) : null}
      {modal === "publish" || modal === "schedule" ? (
        <PostPublish mode={modal} item={item} locale={locale} t={t} close={() => setModal(null)} saved={setItem} />
      ) : null}
    </div>
  );
}

function formatPostTime(value: string, locale: Locale) {
  return new Date(value).toLocaleString(locale, { timeZone: "Asia/Bahrain", dateStyle: "medium", timeStyle: "short" });
}

function PostPublish({
  mode,
  item,
  locale,
  t,
  close,
  saved
}: {
  mode: "publish" | "schedule";
  item: ContentRecord;
  locale: Locale;
  t: TranslatePost;
  close: () => void;
  saved: (item: ContentRecord) => void;
}) {
  const api = useMarkosClient(locale);
  const [at, setAt] = useState("");
  const [target, setTarget] = useState<PostDestination>();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const locked = useRef(false);
  const { dialogRef, onCancel, onKeyDown } = useModalDialog({ onClose: close, closeDisabled: submitting });
  const scheduled = mode === "schedule";
  const date = at ? new Date(`${at}+03:00`) : null;
  const [firstSlot] = useState(() => {
    const halfHour = 30 * 60 * 1000;
    return bahrainInputValue(new Date((Math.floor(Date.now() / halfHour) + 1) * halfHour).toISOString());
  });
  const destination = useCallback(async (): Promise<PostDestination> => {
    const [readiness, live] = await Promise.all([api.publishReadiness(item.id), api.publishingLiveReadiness()]);
    const { accountId, username, connected } = readiness.connection;
    if (!connected || !accountId || !username || !live.connection.connected || live.connection.accountId !== accountId)
      throw new Error(t("Connect your Instagram professional account first.", "اربط حساب إنستغرام الاحترافي أولاً."));
    if (readiness.contentItem?.revision !== item.revision || readiness.contentItem?.status !== "APPROVED")
      throw new Error(t("This draft changed. Reopen it and review it again.", "تغيّرت المسودة. أعد فتحها وراجعها من جديد."));
    const valid = readiness.ready || (readiness.reasons.length > 0 && readiness.reasons.every((reason) => ignoredScheduleReasons.has(reason)));
    if (live.mode !== "live" || !live.ready || !valid)
      throw new Error(
        t(
          "Instagram publishing isn’t available for this post. Check the connection and publishing settings.",
          "النشر على إنستغرام غير متاح لهذا المنشور. تحقّق من الربط وإعدادات النشر."
        )
      );
    return { id: accountId, label: `@${username}` };
  }, [api, item.id, item.revision, t]);
  useEffect(() => {
    let mounted = true;
    void destination()
      .then((verified) => {
        if (mounted) setTarget(verified);
      })
      .catch((problem) => {
        if (mounted)
          setError(problem instanceof Error ? problem.message : t("Couldn’t check Instagram publishing. Try again.", "تعذّر التحقّق من النشر. حاول مجدداً."));
      });
    return () => {
      mounted = false;
    };
  }, [destination, t]);

  async function confirm() {
    if (locked.current || !target) return;
    if (scheduled && (!date || !(date.getTime() > Date.now()))) {
      setError(t("Choose a future time in Bahrain.", "اختر وقتاً مستقبلياً بتوقيت البحرين."));
      return;
    }
    locked.current = true;
    setSubmitting(true);
    setError("");
    try {
      if ((await destination()).id !== target.id) {
        setTarget(undefined);
        throw new Error(
          t("The Instagram account changed. Reopen this dialog to review the destination.", "تغيّر حساب إنستغرام. أعد فتح النافذة لمراجعة الوجهة.")
        );
      }
      if (scheduled && date) saved(await api.scheduleContent(item.id, date.toISOString(), item.revision));
      if (!scheduled) {
        await api.publishContentNow(item.id, item.revision);
        saved(await api.contentItem(item.id));
      }
      close();
    } catch (problem) {
      setError(
        revisionNotice(problem, locale) ??
          (problem instanceof Error
            ? problem.message
            : t("Couldn’t confirm publishing. Reopen this dialog to check the latest status.", "تعذّر تأكيد النشر. أعد فتح النافذة للتحقّق من الحالة."))
      );
    } finally {
      locked.current = false;
      setSubmitting(false);
    }
  }

  return (
    <dialog ref={dialogRef} onCancel={onCancel} onKeyDown={onKeyDown} className="post-publish-dialog" aria-labelledby="post-publish-title">
      <h2 id="post-publish-title">{scheduled ? t("Schedule post", "جدولة المنشور") : t("Publish now?", "النشر الآن؟")}</h2>
      {target ? (
        <p>{t(`Instagram account: ${target.label}`, `حساب إنستغرام: ${target.label}`)}</p>
      ) : !error ? (
        <p role="status">{t("Checking Instagram…", "نتحقّق من إنستغرام…")}</p>
      ) : null}
      {scheduled ? (
        <>
          <p>{t("Bahrain time", "بتوقيت البحرين")}</p>
          <PublishTimeFields locale={locale} value={at} onChange={setAt} disabled={submitting} min={firstSlot} />
        </>
      ) : null}
      {error ? (
        <p role="alert" className="workspace-chat-error">
          {error}
        </p>
      ) : null}
      <div className="post-inline-actions">
        <button className="post-design-primary" disabled={!target || submitting || (scheduled && !date)} onClick={() => void confirm()}>
          {submitting ? t("Saving…", "جارٍ الحفظ…") : scheduled ? t("Confirm schedule", "تأكيد الجدولة") : t("Confirm publish", "تأكيد النشر")}
        </button>
        <button disabled={submitting} onClick={close}>
          {t("Cancel", "إلغاء")}
        </button>
      </div>
    </dialog>
  );
}

function SourcePhoto({ file }: { file: File }) {
  const src = usePostImage(file);
  return <img src={src} className="post-chat-source" alt={file.name} />;
}
