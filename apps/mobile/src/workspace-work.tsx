import React, { useState } from "react";
import { View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import {
  guidanceOutput,
  contentReadinessIssue,
  workspaceCampaignPosts,
  type ContentRecord,
  type MediaAssetRecord,
  type PublishReadiness,
  type WorkspaceAssistantReference,
  type WorkspaceAssistantTurn
} from "@markos/shared-types";
import { useAccount, useAppearance } from "./providers";
import { AssistantArtifact } from "./assistant-artifact";
import { Button, Card, Disclosure, Loading, Notice, TextAction, Txt } from "./ui";
import { MediaPreview } from "./studio/media-preview";
import { PlannedTime } from "./studio/planned-time";
import { typeLabel } from "./content";

type FocusWork = (reference: WorkspaceAssistantReference, text: string, title: string) => void;

export function WorkspaceWork({ turn, focus }: { turn: WorkspaceAssistantTurn; focus: FocusWork }) {
  const { t } = useAppearance();
  const [open, setOpen] = useState(false);
  const artifact = turn.result!;
  return (
    <>
      <AssistantArtifact artifact={artifact} expanded={open} toggle={() => setOpen(!open)} />
      {artifact.draftWork === "PREPARING" ? <Txt muted>{t("Preparing this draft in the background…", "أُجهّز هذه المسودة في الخلفية…")}</Txt> : null}
      {artifact.draftWork === "FAILED" ? (
        <Notice>
          {t("This draft needs attention. Review it here, or ask me to try again.", "تحتاج هذه المسودة إلى مراجعة. راجعها هنا أو اطلب مني المحاولة مجددًا.")}
        </Notice>
      ) : null}
      {open ? (
        <Card>
          {artifact.kind === "CAMPAIGN" ? <CampaignWork id={artifact.id} focus={focus} /> : null}
          {artifact.kind === "CONTENT" ? <DraftWork turn={turn} focus={focus} /> : null}
          {artifact.kind === "STRATEGY" ? <StrategyWork turn={turn} /> : null}
        </Card>
      ) : null}
    </>
  );
}

function CampaignWork({ id, focus }: { id: string; focus: FocusWork }) {
  const { api, scope } = useAccount();
  const { t } = useAppearance();
  const router = useRouter();
  const [limit, setLimit] = useState(7);
  const review = useQuery({ queryKey: [scope, "chat-campaign", id], queryFn: () => api.campaignReview(id) });
  const ideas = review.data ? workspaceCampaignPosts(review.data.campaign.content) : [];
  return (
    <>
      {review.isPending ? <Loading /> : null}
      {review.isError ? <Notice error>{t("Couldn’t load the plan. Reopen it to try again.", "تعذّر تحميل الخطة. أعد فتحها للمحاولة مجددًا.")}</Notice> : null}
      {review.data ? <Txt>{review.data.campaign.content.summary}</Txt> : null}
      {ideas.slice(0, limit).map((idea) => {
        const draft = review.data?.items.find((item) => item.campaignWeek === idea.week && item.campaignActionIndex === idea.actionIndex);
        const editable = draft && ["DRAFT", "IN_REVIEW"].includes(draft.status);
        return (
          <View key={`${idea.week}:${idea.actionIndex}`} style={{ gap: 5, paddingVertical: 6 }}>
            <Txt variant="meta" muted>
              {t(`Day ${idea.day}`, `اليوم ${idea.day}`)} · {typeLabel(idea.contentType, t)}
            </Txt>
            <Txt variant="label">{idea.title}</Txt>
            <Txt>{idea.description}</Txt>
            {!draft || editable ? (
              <TextAction
                label={editable ? t("Continue draft", "متابعة المسودة") : t("Prepare this post", "تجهيز هذا المنشور")}
                onPress={() =>
                  focus(
                    editable ? { contentItemId: draft.id } : { campaignId: id, week: idea.week, actionIndex: idea.actionIndex },
                    editable
                      ? t(`Let’s work on “${idea.title}”.`, `لنواصل العمل على «${idea.title}».`)
                      : t(`Prepare “${idea.title}” from this campaign.`, `جهّز «${idea.title}» من هذه الحملة.`),
                    idea.title
                  )
                }
              />
            ) : (
              <Txt muted>{t("Already prepared", "تم التجهيز")}</Txt>
            )}
          </View>
        );
      })}
      {ideas.length > limit ? <TextAction label={t("Show more ideas", "عرض أفكار أخرى")} onPress={() => setLimit(limit + 7)} /> : null}
      <TextAction label={t("Open Campaigns", "فتح الحملات")} onPress={() => router.push({ pathname: "/campaign/[id]", params: { id } })} />
    </>
  );
}

function DraftWork({ turn, focus }: { turn: WorkspaceAssistantTurn; focus: FocusWork }) {
  const artifact = turn.result!;
  const { api, scope } = useAccount();
  const { t } = useAppearance();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [choice, setChoice] = useState<"publish" | "schedule" | null>(null);
  const [readiness, setReadiness] = useState<PublishReadiness>();
  const [time, setTime] = useState<string>();
  const read = useQuery({
    queryKey: [scope, "chat-draft", artifact.id, artifact.draftWork, artifact.status, artifact.contentRevision],
    queryFn: async () => {
      const record = await api.contentConversation(artifact.id);
      const references = await Promise.all(
        record.contentItem.mediaItems.map((item) => (item.mediaAssetId ? api.mediaAsset(item.mediaAssetId).catch(() => null) : null))
      );
      return { record, assets: references.filter((asset): asset is MediaAssetRecord => asset !== null) };
    }
  });
  const item: ContentRecord | undefined = read.data?.record.contentItem;
  const latestRun = read.data?.record.latestRun;
  const pendingReview = latestRun?.confirmation;
  const review = latestRun?.id === artifact.reviewRunId ? pendingReview : null;
  const assets = read.data?.assets ?? [];
  const editable = !!item && ["DRAFT", "IN_REVIEW"].includes(item.status);
  const preparing = artifact.draftWork === "PREPARING" || ["QUEUED", "RUNNING", "DISPATCHING"].includes(read.data?.record.latestRun?.status ?? "");
  const canMarkReady = editable && !preparing && !pendingReview && contentReadinessIssue(item, assets) === null;
  async function run(action: () => Promise<unknown>, success: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      setNotice(success);
      await read.refetch();
    } catch {
      setError(t("Couldn’t complete that action. Check the draft before trying again.", "تعذّر إكمال الإجراء. راجع المسودة قبل إعادة المحاولة."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {artifact.ideaPreview?.length ? (
        <Disclosure title={t("Creative idea", "فكرة التصميم")} defaultOpen={preparing}>
          {artifact.ideaPreview.map((idea, index) => (
            <Txt key={index}>
              {idea.title ? `${idea.title} · ` : ""}
              {idea.description}
            </Txt>
          ))}
        </Disclosure>
      ) : null}
      {read.isPending ? <Loading /> : null}
      {read.isError ? <Notice error>{t("Couldn’t load the draft.", "تعذّر تحميل المسودة.")}</Notice> : null}
      {assets[0] ? <MediaPreview key={assets[0].id} asset={assets[0]} gallery={assets} canvas /> : null}
      {item?.caption ? (
        <Disclosure title={t("Caption", "النص")} defaultOpen={!assets.length}>
          <Txt selectable>{item.caption}</Txt>
        </Disclosure>
      ) : null}
      {editable && !preparing ? (
        <TextAction
          label={t("Ask for a change", "اطلب تعديلًا")}
          onPress={() => focus({ contentItemId: artifact.id }, "", artifact.title || t("This draft", "هذه المسودة"))}
        />
      ) : null}
      {item && review && artifact.draftWork === "ACTION_NEEDED" ? (
        <>
          {review.consequences.map((line) => (
            <Txt key={line}>{line}</Txt>
          ))}
          <Button
            disabled={busy}
            label={t("Confirm changes", "تأكيد التعديلات")}
            onPress={() =>
              void run(
                () =>
                  api.confirmConversationActions(item.id, read.data!.record.latestRun!.id, {
                    confirmationToken: review.token,
                    expectedRevision: review.revision
                  }),
                t("Changes confirmed.", "تم تأكيد التعديلات.")
              )
            }
          />
        </>
      ) : null}
      {item && canMarkReady ? (
        <Button
          disabled={busy}
          label={t("Mark ready", "تحديد كجاهز")}
          onPress={() => void run(() => api.updateContentStatus(item.id, "APPROVED", item.revision), t("Marked ready.", "المحتوى جاهز."))}
        />
      ) : null}
      {item?.status === "APPROVED" ? (
        <Disclosure title={t("Schedule or publish", "الجدولة أو النشر")}>
          <TextAction label={t("Choose a time", "اختيار موعد")} onPress={() => setChoice("schedule")} />
          <TextAction
            label={t("Publish now…", "النشر الآن…")}
            onPress={() =>
              void run(async () => {
                setReadiness(await api.publishReadiness(item.id));
                setChoice("publish");
              }, "")
            }
          />
          {choice === "schedule" ? (
            <>
              <PlannedTime value={time} change={setTime} disabled={busy} purpose="schedule" />
              <Button
                disabled={busy || !time}
                label={t("Confirm schedule", "تأكيد الجدولة")}
                onPress={() => {
                  if (!time || new Date(time).getTime() <= Date.now()) {
                    setError(t("Choose a publishing time in the future.", "اختر موعد نشر في المستقبل."));
                    return;
                  }
                  void run(() => api.scheduleContent(item.id, time, item.revision), t("Scheduled for Instagram.", "تمت الجدولة على إنستغرام."));
                }}
              />
            </>
          ) : null}
          {choice === "publish" && readiness ? (
            readiness.ready ? (
              <>
                <Txt>
                  {t("Publish this draft to Instagram", "انشر هذه المسودة على إنستغرام")}
                  {readiness.connection.username ? ` @${readiness.connection.username}` : ""}?
                </Txt>
                <Button
                  disabled={busy}
                  label={t("Confirm publish now", "تأكيد النشر الآن")}
                  onPress={() =>
                    void run(
                      async () => {
                        await api.publishContentNow(item.id, item.revision);
                        setChoice(null);
                      },
                      t("Publishing requested. Check this draft for its status.", "طُلب النشر. تابع حالة المسودة هنا.")
                    )
                  }
                />
              </>
            ) : (
              <Notice>{t("Open Create to check the Instagram connection and media.", "افتح الإنشاء لمراجعة الاتصال بإنستغرام والوسائط.")}</Notice>
            )
          ) : null}
        </Disclosure>
      ) : null}
      {notice ? <Notice>{notice}</Notice> : null}
      {error ? <Notice error>{error}</Notice> : null}
      <TextAction label={t("Open full editor", "فتح المحرر الكامل")} onPress={() => router.push({ pathname: "/content/[id]", params: { id: artifact.id } })} />
    </>
  );
}

function StrategyWork({ turn }: { turn: WorkspaceAssistantTurn }) {
  const { api } = useAccount();
  const { t, locale } = useAppearance();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const result = guidanceOutput(turn.strategy ?? {});
  return (
    <>
      {result.sections.map((section) => (
        <Disclosure key={section.key} title={section.title[locale === "ar" ? 1 : 0]}>
          {section.items.map((entry) => (
            <Txt key={entry}>{entry}</Txt>
          ))}
        </Disclosure>
      ))}
      {turn.strategyActive ? (
        <Notice>{t("Saved as your workspace strategy.", "حُفظت كاستراتيجية مساحة عملك.")}</Notice>
      ) : (
        <Button
          disabled={busy}
          label={t("Use as my strategy", "استخدامها كاستراتيجيتي")}
          onPress={() => {
            setBusy(true);
            setError(false);
            void api
              .activateWorkspaceStrategy(turn.id)
              .catch(() => setError(true))
              .finally(() => setBusy(false));
          }}
        />
      )}
      {error ? <Notice error>{t("Couldn’t save the strategy. Try again.", "تعذّر حفظ الاستراتيجية. حاول مجددًا.")}</Notice> : null}
    </>
  );
}
