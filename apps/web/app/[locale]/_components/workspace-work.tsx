"use client";

import { useCallback, useEffect, useState } from "react";
import {
  guidanceOutput,
  contentReadinessIssue,
  workspaceCampaignPosts,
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
import { ContentStudioPreview } from "./content-studio-preview";
import { PublishTimeFields } from "./publish-time-fields";
import { plannedAtInputToIso } from "./content-studio-draft-state";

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
        <div className="workspace-chat-plan workspace-work-details">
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
  const [limit, setLimit] = useState(7);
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
  const ideas = review ? workspaceCampaignPosts(review.campaign.content) : [];
  return (
    <>
      {error ? (
        <p role="alert">{t("Couldn’t load the plan. Reopen it to try again.", "تعذّر تحميل الخطة. أعد فتحها للمحاولة مجددًا.")}</p>
      ) : !review ? (
        <p role="status">{t("Loading the plan…", "جارٍ تحميل الخطة…")}</p>
      ) : (
        <div className="workspace-work-list">
          <p dir="auto">{review.campaign.content.summary}</p>
          {ideas.slice(0, limit).map((idea) => {
            const draft = review.items.find((item) => item.campaignWeek === idea.week && item.campaignActionIndex === idea.actionIndex);
            const editable = draft && ["DRAFT", "IN_REVIEW"].includes(draft.status);
            return (
              <article key={`${idea.week}:${idea.actionIndex}`}>
                <small>
                  {t(`Day ${idea.day}`, `اليوم ${idea.day}`)} · {idea.contentType}
                </small>
                <h4 dir="auto">{idea.title}</h4>
                <p dir="auto">{idea.description}</p>
                {!draft || editable ? (
                  <button
                    type="button"
                    className="workspace-chat-link"
                    onClick={() =>
                      focus(
                        editable ? { contentItemId: draft.id } : { campaignId: id, week: idea.week, actionIndex: idea.actionIndex },
                        editable
                          ? t(`Let’s work on “${idea.title}”.`, `لنواصل العمل على «${idea.title}».`)
                          : t(`Prepare “${idea.title}” from this campaign.`, `جهّز «${idea.title}» من هذه الحملة.`),
                        idea.title
                      )
                    }
                  >
                    {editable ? t("Continue draft", "متابعة المسودة") : t("Prepare this post", "تجهيز هذا المنشور")}
                  </button>
                ) : (
                  <small>{t("Already prepared", "تم التجهيز")}</small>
                )}
              </article>
            );
          })}
          {ideas.length > limit ? (
            <button type="button" className="workspace-chat-link" onClick={() => setLimit(limit + 7)}>
              {t("Show more ideas", "عرض أفكار أخرى")}
            </button>
          ) : null}
        </div>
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
    } catch {
      setError(t("Couldn’t complete that action. Check the draft before trying again.", "تعذّر إكمال الإجراء. راجع المسودة قبل إعادة المحاولة."));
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
            <p key={index} dir="auto">
              {idea.title ? `${idea.title} · ` : ""}
              {idea.description}
            </p>
          ))}
        </details>
      ) : null}
      {!item && !error ? <p role="status">{t("Loading the draft…", "جارٍ تحميل المسودة…")}</p> : null}
      {item && (item.caption || media.some(Boolean)) ? (
        <ContentStudioPreview
          brandName={session?.workspace.name ?? ""}
          locale={locale}
          caption={item.caption}
          contentType={item.contentType}
          media={media}
          presentation="canvas"
        />
      ) : null}
      {editable ? (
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
