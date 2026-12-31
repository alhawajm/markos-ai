"use client";

import { ChevronLeft, ChevronRight, ChevronDown, Clapperboard, Images, Image as Photo, CircleDashed } from "lucide-react";
import { ResultCopy } from "./result-copy";
import { useCallback, useEffect, useState, useRef } from "react";
import {
  guidanceOutput,
  reelDuration,
  type MotionReelOptions,
  contentReadinessIssue,
  campaignWeeks,
  campaignNextStep,
  campaignHandoff,
  campaignShot,
  type CampaignReviewRecord,
  type ContentConversationRecord,
  type Locale,
  type MediaAssetRecord,
  type PublishReadiness,
  type WorkspaceAssistantReference,
  type WorkspaceAssistantTurn
} from "@markos/shared-types";
import { useMarkosClient, useMarkosSession } from "./browser-session";
import { AssistantArtifactCard } from "./assistant-artifact-card";
import { MotionReelComposer } from "./motion-reel-composer";
import { ContentStudioPreview } from "./content-studio-preview";
import { PublishTimeFields } from "./publish-time-fields";
import { plannedAtInputToIso, revisionNotice } from "./content-studio-draft-state";

type Translate = (en: string, ar: string) => string;
type FocusWork = (reference: WorkspaceAssistantReference, text: string, title: string) => void;

export function WorkspaceWork({ turn, locale, focus }: { turn: WorkspaceAssistantTurn; locale: Locale; focus: FocusWork }) {
  const [open, setOpen] = useState(false);
  const t: Translate = (en, ar) => (locale === "ar" ? ar : en);
  const artifact = turn.result!;
  return (
    <>
      <AssistantArtifactCard artifact={artifact} locale={locale} expanded={open} toggle={() => setOpen(!open)} />
      {artifact.draftWork === "PREPARING" ? <p role="status">{t("Preparing this draft in the background…", "أُجهّز هذه المسودة في الخلفية…")}</p> : null}
      {artifact.draftWork === "FAILED" ? (
        <p role="status">
          {t("This draft needs attention. Review it here, or ask me to try again.", "تحتاج هذه المسودة إلى مراجعة. راجعها هنا أو اطلب مني المحاولة مجددًا.")}
        </p>
      ) : null}
      {open ? (
        <div className="workspace-chat-plan workspace-work-details" dir={locale === "ar" ? "rtl" : "ltr"}>
          {artifact.kind === "CAMPAIGN" ? <CampaignWork id={artifact.id} locale={locale} t={t} focus={focus} /> : null}
          {artifact.kind === "CONTENT" ? <DraftWork turn={turn} locale={locale} t={t} focus={focus} /> : null}
          {artifact.kind === "STRATEGY" ? <StrategyWork turn={turn} locale={locale} t={t} /> : null}
        </div>
      ) : null}
    </>
  );
}

function CampaignWork({ id, locale, t, focus }: { id: string; locale: Locale; t: Translate; focus: FocusWork }) {
  const api = useMarkosClient(locale);
  const [review, setReview] = useState<CampaignReviewRecord>();
  const [error, setError] = useState(false);
  const [page, setPage] = useState(0);
  const [active, select] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void api
      .campaignReview(id)
      .then((value) => {
        if (live) setReview(value);
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [api, id]);
  const weeks = review ? campaignWeeks(review.campaign.content) : [];
  const current = weeks[page] ?? weeks[0];
  const suggestion = campaignNextStep(current?.ideas ?? [], review?.items ?? [], t);
  const next = suggestion.next;
  const proceed = () => {
    if (next) focus(...campaignHandoff(id, next, suggestion.draftId, t));
  };
  const Prev = locale === "ar" ? ChevronRight : ChevronLeft;
  const Next = locale === "ar" ? ChevronLeft : ChevronRight;
  function go(index: number) {
    select(null);
    setPage(index);
  }
  return (
    <>
      {error ? (
        <p role="alert">{t("Couldn’t load the plan. Reopen it to try again.", "تعذّر تحميل الخطة. أعد فتحها للمحاولة مجددًا.")}</p>
      ) : !review ? (
        <p role="status">{t("Loading the plan…", "جارٍ تحميل الخطة…")}</p>
      ) : (
        <section className="plan-reader">
          <h4>{t("Content plan", "خطة المحتوى")}</h4>
          <details className="plan-overview">
            <summary>
              {t("Overview", "نظرة عامة")}
              <ChevronDown size={16} />
            </summary>
            <ResultCopy copy={review.campaign.content.summary} />
          </details>
          {current && weeks.length > 1 ? (
            <div className="plan-week">
              <button type="button" aria-label={t("Previous week", "الأسبوع السابق")} disabled={!weeks[page - 1]} onClick={() => go(page - 1)}>
                <Prev size={19} />
              </button>
              <span aria-live="polite">
                {t(
                  "Week " + current.week + " of " + weeks.length,
                  "الأسبوع " + current.week.toLocaleString(locale) + " من " + weeks.length.toLocaleString(locale)
                )}
              </span>
              <button type="button" aria-label={t("Next week", "الأسبوع التالي")} disabled={!weeks[page + 1]} onClick={() => go(page + 1)}>
                <Next size={19} />
              </button>
            </div>
          ) : null}
          {active === null && (suggestion.status || next) ? (
            <div className="plan-next">
              {suggestion.status ? <span>{suggestion.status}</span> : null}
              {next ? (
                <button type="button" className="workspace-chat-link" onClick={proceed}>
                  {suggestion.action}
                </button>
              ) : null}
            </div>
          ) : null}
          {current?.ideas.map((idea) => {
            const draft = review.items.find((i) => i.campaignWeek === idea.week && i.campaignActionIndex === idea.actionIndex);
            const editable = draft && ["DRAFT", "IN_REVIEW"].includes(draft.status);
            const expanded = active === idea.actionIndex;
            const shot = !draft && campaignShot(idea.description);
            const capture = shot === "clip" ? t(" · Film a clip", " · صوّر مقطعًا") : shot === "photo" ? t(" · Take a photo", " · التقط صورة") : "";
            const [Icon, format] =
              idea.contentType === "REEL"
                ? ([Clapperboard, t("Reel", "ريل")] as const)
                : idea.contentType === "CAROUSEL"
                  ? ([Images, t("Carousel", "منشور متعدد")] as const)
                  : idea.contentType === "STORY"
                    ? ([CircleDashed, t("Story", "قصة")] as const)
                    : ([Photo, t("Post", "منشور")] as const);
            return (
              <article key={idea.week + ":" + idea.actionIndex} className="plan-row">
                <button type="button" className="plan-toggle" aria-expanded={expanded} onClick={() => select(expanded ? null : idea.actionIndex)}>
                  <span className="plan-day">
                    {t("Day", "اليوم")}
                    <b>{idea.day.toLocaleString(locale)}</b>
                  </span>
                  <span className="plan-name">
                    <span className="plan-format">
                      <Icon size={15} />
                      {format}
                      {capture}
                      {draft ? (editable ? t(" · Draft", " · مسودة") : t(" · Prepared", " · جاهز")) : ""}
                    </span>

                    <span dir="auto">{idea.title}</span>
                  </span>
                  <ChevronDown size={17} />
                </button>
                {expanded ? (
                  <div className="plan-brief">
                    <ResultCopy copy={idea.description} />
                    {idea.goal ? (
                      <div>
                        <b>{t("Goal", "الهدف")}</b>
                        <ResultCopy copy={idea.goal} />
                      </div>
                    ) : null}
                    {!draft || editable ? (
                      <button
                        type="button"
                        className="workspace-chat-link"
                        onClick={() => focus(...campaignHandoff(id, idea, editable ? draft.id : undefined, t))}
                      >
                        {editable ? t("Continue draft", "متابعة المسودة") : t("Prepare this post", "تجهيز هذا المنشور")}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </section>
      )}
      <a className="workspace-chat-link" href={`/${locale}/app/campaigns?campaign=${id}`}>
        {t("Open Campaigns", "فتح الحملات")}
      </a>
    </>
  );
}

function DraftWork({ turn, locale, t, focus }: { turn: WorkspaceAssistantTurn; locale: Locale; t: Translate; focus: FocusWork }) {
  const artifact = turn.result!;
  const api = useMarkosClient(locale);
  const session = useMarkosSession();
  const [editor, setEditor] = useState<{ assets: MediaAssetRecord[]; previous: MotionReelOptions | undefined; narration: boolean }>();
  const rendering = useRef<AbortController | null>(null);
  useEffect(() => () => rendering.current?.abort(), []);
  const [thread, setThread] = useState<ContentConversationRecord>();
  const [media, setMedia] = useState<Array<MediaAssetRecord | null>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [choice, setChoice] = useState<"publish" | "schedule" | null>(null);
  const [readiness, setReadiness] = useState<PublishReadiness>();
  const [time, setTime] = useState("");
  const read = useCallback(async () => {
    const record = await api.contentConversation(artifact.id);
    const assets = await Promise.all(
      record.contentItem.mediaItems.map((item) => (item.mediaAssetId ? api.mediaAsset(item.mediaAssetId).catch(() => null) : null))
    );
    return { record, assets };
  }, [api, artifact.id]);
  useEffect(() => {
    let live = true;
    void read()
      .then(({ record, assets }) => {
        if (live) {
          setThread(record);
          setMedia(assets);
        }
      })
      .catch(() => {
        if (live) setError(locale === "ar" ? "تعذّر تحميل المسودة." : "Couldn’t load the draft.");
      });
    return () => {
      live = false;
    };
  }, [read, locale, artifact.draftWork, artifact.status, artifact.contentRevision]);
  const item = thread?.contentItem;
  const editable = !!item && ["DRAFT", "IN_REVIEW"].includes(item.status);
  const pendingReview = thread?.latestRun?.confirmation;
  const review = thread?.latestRun?.id === artifact.reviewRunId ? pendingReview : null;
  const preparing = artifact.draftWork === "PREPARING" || ["QUEUED", "RUNNING", "DISPATCHING"].includes(thread?.latestRun?.status ?? "");
  const canMarkReady =
    !editor &&
    editable &&
    !preparing &&
    !pendingReview &&
    contentReadinessIssue(
      item,
      media.filter((asset): asset is MediaAssetRecord => !!asset)
    ) === null;
  const scheduleAt = plannedAtInputToIso(time);
  async function run(action: () => Promise<unknown>, success: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      setNotice(success);
      const { record, assets } = await read();
      setThread(record);
      setMedia(assets);
    } catch (cause) {
      setError(
        revisionNotice(cause, locale) ??
          t("Couldn’t complete that action. Check the draft before trying again.", "تعذّر إكمال الإجراء. راجع المسودة قبل إعادة المحاولة.")
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {artifact.ideaPreview?.length ? (
        <details open={preparing || undefined}>
          <summary>{t("Creative idea", "فكرة التصميم")}</summary>
          {artifact.ideaPreview.map((idea, index) => (
            <div key={index}>
              {idea.title ? <strong dir="auto">{idea.title}</strong> : null}
              <ResultCopy copy={idea.description} />
            </div>
          ))}
        </details>
      ) : null}
      {!item && !error ? <p role="status">{t("Loading the draft…", "جارٍ تحميل المسودة…")}</p> : null}
      {item && !editor && (item.caption || media.some(Boolean)) ? (
        <ContentStudioPreview
          brandName={session?.workspace.name ?? ""}
          locale={locale}
          caption={item.caption}
          contentType={item.contentType}
          media={media}
          presentation="canvas"
        />
      ) : null}
      {editable && item.contentType === "REEL" && !preparing && !pendingReview && item.mediaItems[0] ? (
        <>
          <button
            type="button"
            className="workspace-chat-link"
            disabled={busy}
            onClick={() => {
              if (editor) {
                setEditor(undefined);
                return;
              }
              void run(async () => {
                const [assets, job, capabilities] = await Promise.all([api.mediaAssets(), api.latestMediaGenerationJob(item.id), api.videoCapabilities()]);
                setEditor({ assets, previous: job?.motion, narration: !!capabilities.narration });
              }, "");
            }}
          >
            {editor ? t("Close editor", "إغلاق المحرر") : t("Edit Reel scenes", "تعديل مشاهد الريل")}
          </button>
          {editor ? (
            <MotionReelComposer
              api={api}
              assets={editor.assets}
              narration={editor.narration}
              previous={editor.previous}
              item={item}
              duration={item.mediaItems[0].generationDurationSeconds ?? 8}
              disabled={busy}
              t={t}
              onUploaded={(asset) =>
                setEditor((current) => (current ? { ...current, assets: [asset, ...current.assets.filter((a) => a.id !== asset.id)] } : current))
              }
              generate={async (motion) =>
                run(
                  async () => {
                    const slot = item.mediaItems[0]!;
                    const controller = new AbortController();
                    rendering.current = controller;
                    await api.useReelInChat(
                      item.id,
                      {
                        contentMediaItemId: slot.id,
                        expectedRevision: item.revision,
                        durationSeconds: reelDuration(slot.generationDurationSeconds ?? 8),
                        motion
                      },
                      controller.signal
                    );
                    setEditor(undefined);
                  },
                  t("Reel saved to your draft.", "حُفظ الريل في المسودة.")
                )
              }
            />
          ) : null}
        </>
      ) : null}
      {editable && !editor ? (
        <button
          type="button"
          className="workspace-chat-link"
          disabled={preparing || busy}
          onClick={() => focus({ contentItemId: artifact.id }, "", artifact.title || t("This draft", "هذه المسودة"))}
        >
          {t("Ask for a change", "اطلب تعديلًا")}
        </button>
      ) : null}
      {item && review && thread?.latestRun && artifact.draftWork === "ACTION_NEEDED" ? (
        <>
          {review.consequences.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <button
            type="button"
            className="studio-button"
            disabled={busy}
            onClick={() =>
              void run(
                () => api.confirmConversationActions(item.id, thread.latestRun!.id, { confirmationToken: review.token, expectedRevision: review.revision }),
                t("Changes confirmed.", "تم تأكيد التعديلات.")
              )
            }
          >
            {t("Confirm changes", "تأكيد التعديلات")}
          </button>
        </>
      ) : null}
      {item && canMarkReady ? (
        <button
          type="button"
          className="studio-button studio-button-primary"
          disabled={busy}
          onClick={() => void run(() => api.updateContentStatus(item.id, "APPROVED", item.revision), t("Marked ready.", "المحتوى جاهز."))}
        >
          {t("Mark ready", "تحديد كجاهز")}
        </button>
      ) : null}
      {item?.status === "APPROVED" ? (
        <details>
          <summary>{t("Schedule or publish", "الجدولة أو النشر")}</summary>
          <div className="workspace-work-actions">
            <button type="button" className="studio-button" disabled={busy} onClick={() => setChoice("schedule")}>
              {t("Choose a time", "اختيار موعد")}
            </button>
            <button
              type="button"
              className="studio-button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  setReadiness(await api.publishReadiness(item.id));
                  setChoice("publish");
                }, "")
              }
            >
              {t("Publish now…", "النشر الآن…")}
            </button>
          </div>
          {choice === "schedule" ? (
            <>
              <PublishTimeFields value={time} onChange={setTime} locale={locale} disabled={busy} />
              <button
                type="button"
                className="studio-button studio-button-primary"
                disabled={busy || !scheduleAt}
                onClick={() => {
                  if (!scheduleAt || new Date(scheduleAt).getTime() <= Date.now()) {
                    setError(t("Choose a publishing time in the future.", "اختر موعد نشر في المستقبل."));
                    return;
                  }
                  void run(() => api.scheduleContent(item.id, scheduleAt, item.revision), t("Scheduled for Instagram.", "تمت الجدولة على إنستغرام."));
                }}
              >
                {t("Confirm schedule (Bahrain time)", "تأكيد الجدولة بتوقيت البحرين")}
              </button>
            </>
          ) : null}
          {choice === "publish" && readiness ? (
            readiness.ready ? (
              <>
                <p>
                  {t("Publish this draft to Instagram", "انشر هذه المسودة على إنستغرام")}
                  {readiness.connection.username ? ` @${readiness.connection.username}` : ""}?
                </p>
                <button
                  type="button"
                  className="studio-button studio-button-primary"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      async () => {
                        await api.publishContentNow(item.id, item.revision);
                        setChoice(null);
                      },
                      t("Publishing requested. Check this draft for its status.", "طُلب النشر. تابع حالة المسودة هنا.")
                    )
                  }
                >
                  {t("Confirm publish now", "تأكيد النشر الآن")}
                </button>
              </>
            ) : (
              <p>
                {t(
                  "This draft isn’t ready to publish on Instagram. Open Create to check the connection and media.",
                  "هذه المسودة غير جاهزة للنشر على إنستغرام. افتح الإنشاء لمراجعة الاتصال والوسائط."
                )}
              </p>
            )
          ) : null}
        </details>
      ) : null}
      {notice ? <p role="status">{notice}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      <a className="workspace-chat-link" href={`/${locale}/app/content-studio?item=${artifact.id}`}>
        {t("Open full editor", "فتح المحرر الكامل")}
      </a>
    </>
  );
}

function StrategyWork({ turn, locale, t }: { turn: WorkspaceAssistantTurn; locale: Locale; t: Translate }) {
  const api = useMarkosClient(locale);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const result = guidanceOutput(turn.strategy ?? {});
  return (
    <>
      {result.sections.map((section) => (
        <details key={section.key}>
          <summary>{section.title[locale === "ar" ? 1 : 0]}</summary>
          <ul>
            {section.items.map((entry) => (
              <li key={entry} dir="auto">
                {entry}
              </li>
            ))}
          </ul>
        </details>
      ))}
      {turn.strategyActive ? (
        <p role="status">{t("Saved as your workspace strategy.", "حُفظت كاستراتيجية مساحة عملك.")}</p>
      ) : (
        <button
          type="button"
          className="studio-button studio-button-primary"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError(false);
            void api
              .activateWorkspaceStrategy(turn.id)
              .catch(() => setError(true))
              .finally(() => setBusy(false));
          }}
        >
          {t("Use as my strategy", "استخدامها كاستراتيجيتي")}
        </button>
      )}
      {error ? <p role="alert">{t("Couldn’t save the strategy. Try again.", "تعذّر حفظ الاستراتيجية. حاول مجددًا.")}</p> : null}
    </>
  );
}
