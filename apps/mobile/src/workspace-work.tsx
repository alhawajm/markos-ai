import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { ChevronLeft, ChevronRight, ChevronDown, Clapperboard, Images, Image as Photo, CircleDashed } from "lucide-react-native";
import { PostText, usePostFlowTheme } from "./post-design/theme";
import { ResultCopy } from "./result-copy";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import {
  guidanceOutput,
  reelDuration,
  contentReadinessIssue,
  campaignWeeks,
  campaignNextStep,
  type ContentRecord,
  type MediaAssetRecord,
  type PublishReadiness,
  type WorkspaceAssistantReference,
  type WorkspaceAssistantTurn
} from "@markos/shared-types";
import { useAccount, useAppearance } from "./providers";
import { AssistantArtifact } from "./assistant-artifact";
import { Button, Card, Disclosure, Loading, Notice, TextAction, Txt } from "./ui";
import { MotionReel } from "./studio/motion-reel";
import { MediaPreview } from "./studio/media-preview";
import { PlannedTime } from "./studio/planned-time";
import { typeLabel } from "./content";

type FocusWork = (reference: WorkspaceAssistantReference, text: string, title: string) => void;

export function WorkspaceWork({ turn, focus, onReview }: { turn: WorkspaceAssistantTurn; focus: FocusWork; onReview?: () => void }) {
  const { t } = useAppearance();
  const [open, setOpen] = useState(false);
  const artifact = turn.result!;
  return (
    <>
      <AssistantArtifact
        artifact={artifact}
        expanded={open}
        toggle={() => {
          onReview?.();
          setOpen(!open);
        }}
      />
      {artifact.draftWork === "PREPARING" ? <Txt muted>{t("Preparing this draft in the background…", "أُجهّز هذه المسودة في الخلفية…")}</Txt> : null}
      {artifact.draftWork === "FAILED" ? (
        <Notice>
          {t("This draft needs attention. Review it here, or ask me to try again.", "تحتاج هذه المسودة إلى مراجعة. راجعها هنا أو اطلب مني المحاولة مجددًا.")}
        </Notice>
      ) : null}
      {open ? (
        <Card style={artifact.kind === "CAMPAIGN" ? { padding: 14, gap: 8 } : undefined}>
          {artifact.kind === "CAMPAIGN" ? <CampaignWork id={artifact.id} focus={focus} onReview={onReview} /> : null}
          {artifact.kind === "CONTENT" ? <DraftWork turn={turn} focus={focus} /> : null}
          {artifact.kind === "STRATEGY" ? <StrategyWork turn={turn} /> : null}
        </Card>
      ) : null}
    </>
  );
}

function CampaignWork({ id, focus, onReview }: { id: string; focus: FocusWork; onReview?: (() => void) | undefined }) {
  const { api, scope } = useAccount();
  const { colors, t, locale } = useAppearance();
  const palette = usePostFlowTheme();
  const rtl = locale === "ar";
  const row = rtl ? "row-reverse" : "row";
  const router = useRouter();
  const [page, setPage] = useState(0);
  const [active, select] = useState<number | null>(null);
  const [overview, describe] = useState(false);
  const review = useQuery({ queryKey: [scope, "chat-campaign", id], queryFn: () => api.campaignReview(id) });
  if (!review.data)
    return review.isPending ? <Loading /> : <TextAction label={t("Retry loading the plan", "إعادة تحميل الخطة")} onPress={() => void review.refetch()} />;
  const { campaign, items } = review.data;
  const plan = campaign.content;
  const weeks = campaignWeeks(plan);
  const current = weeks[page] ?? weeks[0];
  const suggestion = campaignNextStep(current?.ideas ?? [], items, t);
  const Prev = rtl ? ChevronRight : ChevronLeft;
  const Next = rtl ? ChevronLeft : ChevronRight;
  const nav = (delta: number) => {
    const enabled = !!weeks[page + delta];
    const Icon = delta < 0 ? Prev : Next;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={delta < 0 ? t("Previous week", "الأسبوع السابق") : t("Next week", "الأسبوع التالي")}
        accessibilityState={{ disabled: !enabled }}
        disabled={!enabled}
        style={({ pressed }) => ({ width: 44, height: 44, justifyContent: "center", alignItems: "center", opacity: enabled ? (pressed ? 0.6 : 1) : 0.25 })}
        onPress={() => {
          onReview?.();
          setPage(page + delta);
          select(null);
          describe(false);
        }}
      >
        <Icon size={20} color={palette.ink} />
      </Pressable>
    );
  };
  return (
    <>
      <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
        <PostText variant="heading" style={{ fontSize: 18, lineHeight: 25 }}>
          {t("Content plan", "خطة المحتوى")}
        </PostText>
        <Pressable
          onPress={() => {
            onReview?.();
            describe(!overview);
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded: overview }}
          style={{ flexDirection: row, alignItems: "center", gap: 4, minHeight: 44 }}
        >
          <PostText variant="label" style={{ fontSize: 14, color: colors.link }}>
            {t("Overview", "نظرة عامة")}
          </PostText>
          <ChevronDown color={colors.link} size={16} style={{ transform: [{ rotate: overview ? "180deg" : "0deg" }] }} />
        </Pressable>
      </View>
      {overview ? (
        <View style={{ paddingBottom: 10 }}>
          <ResultCopy compact copy={plan.summary} />
        </View>
      ) : null}
      {current && weeks.length > 1 ? (
        <View style={{ borderRadius: 14, backgroundColor: palette.nav, alignItems: "center", justifyContent: "space-between", flexDirection: row }}>
          {nav(-1)}
          <PostText variant="label" accessibilityLiveRegion="polite" style={{ fontSize: 14 }}>
            {t("Week " + current.week + " of " + weeks.length, "الأسبوع " + current.week.toLocaleString(locale) + " من " + weeks.length.toLocaleString(locale))}
          </PostText>
          {nav(1)}
        </View>
      ) : null}
      {active === null && suggestion.status ? (
        <View style={{ padding: 12, borderRadius: 14, backgroundColor: colors.surfaceMuted }}>
          <PostText variant="meta">{suggestion.status}</PostText>
        </View>
      ) : null}
      <View>
        {current?.ideas.map((idea, index) => {
          const draft = items.find((i) => i.campaignWeek === idea.week && i.campaignActionIndex === idea.actionIndex);
          const editable = draft && ["DRAFT", "IN_REVIEW"].includes(draft.status);
          const expanded = active === idea.actionIndex;
          const Icon =
            idea.contentType === "REEL" ? Clapperboard : idea.contentType === "CAROUSEL" ? Images : idea.contentType === "STORY" ? CircleDashed : Photo;
          const day = t("Day " + idea.day, "اليوم " + idea.day.toLocaleString(locale));
          const format = typeLabel(idea.contentType, t);
          return (
            <View key={idea.week + ":" + idea.actionIndex} style={{ borderTopWidth: index ? 1 : 0, borderColor: colors.border }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={[active === null && suggestion.next?.actionIndex === idea.actionIndex && suggestion.action, day, format, idea.title]
                  .filter(Boolean)
                  .join(", ")}
                accessibilityState={{ expanded }}
                style={({ pressed }) => ({ flexDirection: row, alignItems: "center", gap: 12, paddingVertical: 14, opacity: pressed ? 0.65 : 1 })}
                onPress={() => {
                  onReview?.();
                  select(expanded ? null : idea.actionIndex);
                }}
              >
                <View
                  style={{
                    width: 40,
                    minHeight: 44,
                    borderRadius: 12,
                    justifyContent: "center",
                    alignItems: "center",
                    backgroundColor: expanded ? palette.user : palette.nav
                  }}
                >
                  <PostText typography="caption" muted>
                    {t("Day", "اليوم")}
                  </PostText>
                  <PostText variant="heading" style={{ fontSize: 17, lineHeight: 20 }}>
                    {idea.day.toLocaleString(locale)}
                  </PostText>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: row, gap: 5, alignItems: "center" }}>
                    <Icon size={14} color={colors.link} />
                    <PostText typography="caption" muted>
                      {format}
                      {draft ? (editable ? t(" · Draft", " · مسودة") : t(" · Prepared", " · جاهز")) : ""}
                    </PostText>
                  </View>
                  {active === null && suggestion.next?.actionIndex === idea.actionIndex ? (
                    <PostText variant="label" style={{ fontSize: 13, color: colors.link }}>
                      {suggestion.action}
                    </PostText>
                  ) : null}
                  <PostText variant="label" style={{ fontSize: 15, lineHeight: 21 }}>
                    {idea.title}
                  </PostText>
                </View>
                <ChevronDown size={18} color={palette.muted} style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }} />
              </Pressable>
              {expanded ? (
                <View style={{ gap: 12, padding: 14, borderRadius: 14, backgroundColor: palette.nav, marginBottom: 14 }}>
                  <ResultCopy compact copy={idea.description} />
                  {idea.goal ? (
                    <View style={{ gap: 4 }}>
                      <PostText variant="label" style={{ fontSize: 13, color: colors.link }}>
                        {t("Goal", "الهدف")}
                      </PostText>
                      <ResultCopy compact copy={idea.goal} />
                    </View>
                  ) : null}
                  {!draft || editable ? (
                    <TextAction
                      label={editable ? t("Continue draft", "متابعة المسودة") : t("Prepare this post", "تجهيز هذا المنشور")}
                      onPress={() =>
                        focus(
                          editable ? { contentItemId: draft.id } : { campaignId: id, week: idea.week, actionIndex: idea.actionIndex },
                          editable
                            ? t("Let’s work on “" + idea.title + "”.", "لنواصل العمل على «" + idea.title + "».")
                            : t("Prepare “" + idea.title + "” from this campaign.", "جهّز «" + idea.title + "» من هذه الحملة."),
                          idea.title
                        )
                      }
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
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
  const [editingReel, editReel] = useState(false);
  const rendering = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => rendering.current?.abort(), []);
  const library = useQuery({ queryKey: [scope, "media"], enabled: editingReel, queryFn: () => api.mediaAssets() });
  const videoJob = useQuery({ queryKey: [scope, "video-job", artifact.id], enabled: editingReel, queryFn: () => api.latestMediaGenerationJob(artifact.id) });
  const capabilities = useQuery({ queryKey: [scope, "video-capabilities"], enabled: editingReel, queryFn: () => api.videoCapabilities() });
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
  const canMarkReady = !editingReel && editable && !preparing && !pendingReview && contentReadinessIssue(item, assets) === null;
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
            <View key={index} style={{ gap: 5 }}>
              {idea.title ? <PostText variant="label">{idea.title}</PostText> : null}
              <ResultCopy compact copy={idea.description} />
            </View>
          ))}
        </Disclosure>
      ) : null}
      {read.isPending ? <Loading /> : null}
      {read.isError ? <Notice error>{t("Couldn’t load the draft.", "تعذّر تحميل المسودة.")}</Notice> : null}
      {editable && item.contentType === "REEL" && !preparing && !pendingReview && item.mediaItems[0] ? (
        <>
          <TextAction
            disabled={busy}
            label={editingReel ? t("Close editor", "إغلاق المحرر") : t("Edit Reel scenes", "تعديل مشاهد الريل")}
            onPress={() => editReel(!editingReel)}
          />
          {editingReel ? (
            <MotionReel
              item={item}
              job={videoJob.data}
              narration={!!capabilities.data?.narration}
              mediaId={item.mediaItems[0].id}
              duration={item.mediaItems[0].generationDurationSeconds ?? 8}
              assets={library.data ?? []}
              disabled={busy || videoJob.isLoading}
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
                    editReel(false);
                  },
                  t("Reel saved to your draft.", "حُفظ الريل في المسودة.")
                )
              }
            />
          ) : null}
        </>
      ) : null}
      {!editingReel && assets[0] ? <MediaPreview key={assets[0].id} asset={assets[0]} gallery={assets} canvas /> : null}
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
