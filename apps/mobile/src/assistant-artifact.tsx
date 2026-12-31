import React from "react";
import { Pressable, View } from "react-native";
import { PostText } from "./post-design/theme";
import { ArrowUpRight, ChevronDown } from "lucide-react-native";
import { useRouter } from "expo-router";
import { campaignLastDay, campaignPrepLine, type WorkspaceAssistantArtifact } from "@markos/shared-types";
import { useAppearance } from "./providers";
import { Card, Row } from "./ui";
import { typeLabel } from "./content";
export function AssistantArtifact({ artifact, expanded, toggle }: { artifact: WorkspaceAssistantArtifact; expanded?: boolean; toggle?: () => void }) {
  const { t, locale, colors } = useAppearance(),
    router = useRouter();
  const campaign = artifact.kind === "CAMPAIGN",
    content = artifact.kind === "CONTENT";
  const preparation = campaign && !expanded && campaignPrepLine(artifact.preparation, t);
  const label = campaign ? t("Campaign", "حملة") : content ? t("Content draft", "مسودة محتوى") : t("Strategy", "استراتيجية");
  const open = campaign ? t("Open campaign", "فتح الحملة") : content ? t("Open draft", "فتح المسودة") : t("Open strategy", "فتح الاستراتيجية");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${open}: ${artifact.title || label}`}
      accessibilityState={toggle ? { expanded } : undefined}
      onPress={
        toggle ??
        (() =>
          campaign
            ? router.push({ pathname: "/campaign/[id]", params: { id: artifact.id } })
            : content
              ? router.push({ pathname: "/content/[id]", params: { id: artifact.id } })
              : router.push({ pathname: "/strategy", params: { plan: artifact.id } }))
      }
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      <Card>
        <PostText variant="meta" muted>
          {label}
          {artifact.contentType ? ` · ${typeLabel(artifact.contentType, t)}` : ""}
        </PostText>
        <PostText variant="heading" numberOfLines={2}>
          {artifact.title || label}
        </PostText>
        {artifact.summary && !campaign ? (
          <PostText muted numberOfLines={2}>
            {artifact.summary}
          </PostText>
        ) : null}
        {campaign ? (
          <Row style={{ flexWrap: "wrap", gap: 20 }}>
            {[
              [artifact.postCount, t("posts", "منشورات")],
              [artifact.durationDays, t("days", "أيام")],
              [artifact.publishesPerDay, t("per day", "يوميًا")]
            ].map(([value, label], i) =>
              typeof value === "number" ? (
                <View key={i}>
                  <PostText variant="heading">{value.toLocaleString(locale)}</PostText>
                  <PostText variant="meta" muted>
                    {label}
                  </PostText>
                </View>
              ) : null
            )}
          </Row>
        ) : null}
        {preparation ? <PostText variant="meta">{preparation}</PostText> : null}
        {artifact.startsAt ? (
          <PostText variant="meta" muted>
            {new Date(artifact.startsAt).toLocaleDateString(locale, { timeZone: "Asia/Bahrain", dateStyle: "medium" })}
            {artifact.endsAt ? ` – ${campaignLastDay(artifact.endsAt).toLocaleDateString(locale, { timeZone: "Asia/Bahrain", dateStyle: "medium" })}` : ""}
          </PostText>
        ) : null}
        <Row>
          <PostText variant="label" style={{ color: colors.link }}>
            {toggle ? (expanded ? t("Hide details", "إخفاء التفاصيل") : campaign ? t("View plan", "عرض الخطة") : t("Review here", "مراجعة هنا")) : open}
          </PostText>
          {toggle ? (
            <ChevronDown size={17} color={colors.link} style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }} />
          ) : (
            <ArrowUpRight size={18} color={colors.link} />
          )}
        </Row>
      </Card>
    </Pressable>
  );
}
