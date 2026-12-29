import { ResultCopy } from "../../src/result-copy";
import React, { useState } from "react";
import { RefreshControl, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useIsFocused } from "expo-router/react-navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FileText, Share2, SlidersHorizontal } from "lucide-react-native";
import type { ContentType } from "@markos/shared-types";
import { useAccount, useAppearance } from "../../src/providers";
import { Button, Card, Disclosure, Field, ListGroup, ListRow, Loading, Notice, Row, Screen, Segmented, Sheet, TextAction, Txt } from "../../src/ui";
import { ContentCard, QueryFailure, StatusBadge, typeLabel, statusLabel } from "../../src/content";
import { errorMessage } from "../../src/errors";
import { shareFile } from "../../src/share-file";
import { campaignRows } from "../../src/campaigns/review-model";

export default function CampaignReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, scope, epoch, queryClient } = useAccount();
  const { t, colors, locale } = useAppearance();
  const router = useRouter();
  const focused = useIsFocused();
  const [view, setView] = useState<"plan" | "strategy">("plan");
  const [day, setDay] = useState<number | null>(null);
  const [format, setFormat] = useState<ContentType | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const result = useQuery({ queryKey: [scope, "campaign", id], queryFn: () => api.campaignReview(id), enabled: focused, refetchInterval: 6000 });
  const exportPdf = useMutation({
    mutationFn: async () =>
      shareFile(
        new Uint8Array(await api.exportCampaignPdf(id)),
        `MARKOS-campaign-${id}.pdf`,
        "application/pdf",
        epoch,
        t("Share campaign PDF", "مشاركة ملف الحملة PDF")
      )
  });
  const create = useMutation({
    mutationFn: (slot: { week: number; actionIndex: number }) => api.approveCampaignSuggestion(id, slot),
    onSuccess: async (item) => {
      queryClient.setQueryData([scope, "content", item.id], item);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [scope, "campaign", id] }),
        queryClient.invalidateQueries({ queryKey: [scope, "content"] }),
        queryClient.invalidateQueries({ queryKey: [scope, "campaigns"] })
      ]);
      router.push({ pathname: "/content/[id]", params: { id: item.id } });
    }
  });
  if (!result.data) return <Screen>{result.isPending ? <Loading /> : <QueryFailure error={result.error} retry={() => void result.refetch()} />}</Screen>;
  const { campaign, items } = result.data;
  const plan = campaign.content;
  const rows = campaignRows(campaign, items);
  const visible = rows.filter(
    (row) =>
      (day === null || row.day === day) &&
      (!format || row.type === format) &&
      (!status || row.status === status) &&
      `${row.post.title} ${row.item?.brief ?? row.post.description} ${row.item?.caption ?? ""}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  );
  const days = [...new Set(rows.map((row) => row.day))];
  const states = ["IDEA", "DRAFT", "IN_REVIEW", "APPROVED", "SCHEDULED", "PUBLISHED", "FAILED"];
  return (
    <Screen refreshControl={<RefreshControl refreshing={result.isRefetching} onRefresh={() => void result.refetch()} tintColor={colors.accentText} />}>
      <Txt variant="title">{campaign.title}</Txt>
      <StatusBadge status={campaign.status} />
      <Txt muted>
        {new Date(campaign.startsAt).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Bahrain" })} · {campaign.durationDays}{" "}
        {t("days", "أيام")} · {campaign.publishesPerDay} {t("/ day", "/ يوم")}
      </Txt>
      <TextAction icon={Share2} disabled={exportPdf.isPending} label={t("Share campaign PDF", "مشاركة الحملة PDF")} onPress={() => exportPdf.mutate()} />
      {exportPdf.isError ? <Notice error>{errorMessage(exportPdf.error, t)}</Notice> : null}
      <Segmented
        value={view}
        options={[
          { value: "plan", label: t("Content plan", "خطة المحتوى") },
          { value: "strategy", label: t("Strategy & context", "الاستراتيجية والسياق") }
        ]}
        onChange={setView}
      />
      {view === "strategy" ? (
        <>
          <ResultCopy copy={plan.summary} />
          {plan.objectives.length ? (
            <Card>
              <Txt variant="heading">{t("Objectives", "الأهداف")}</Txt>
              {plan.objectives.map((objective, index) => (
                <Txt key={index}>{objective}</Txt>
              ))}
            </Card>
          ) : null}
          {plan.description ? (
            <Card>
              <Txt variant="heading">{t("Your context", "سياق حملتك")}</Txt>
              <Txt>{plan.description}</Txt>
            </Card>
          ) : null}
          {plan.referenceFiles?.length ? (
            <Card tone="tint">
              <Txt variant="heading">{t("Grounded in your references", "مبنية على مراجعك")}</Txt>
              {plan.referenceSummary ? <Txt>{plan.referenceSummary}</Txt> : null}
              {plan.referenceFiles.map((file, index) => (
                <Row key={index}>
                  <FileText size={20} color={colors.accentText} />
                  <Txt variant="meta">{file.filename}</Txt>
                </Row>
              ))}
            </Card>
          ) : null}
          {plan.pillars.map((pillar, index) => (
            <Card key={index}>
              <Txt variant="heading">{pillar.name}</Txt>
              <Txt>{pillar.rationale}</Txt>
              {pillar.contentAngles.map((angle, i) => (
                <Txt key={i}>• {angle}</Txt>
              ))}
            </Card>
          ))}
          {plan.kpis.length ? (
            <Card>
              <Txt variant="heading">{t("What success looks like", "مؤشرات النجاح")}</Txt>
              {plan.kpis.map((kpi, index) => (
                <Txt key={index}>
                  {kpi.name}: {kpi.target}
                </Txt>
              ))}
            </Card>
          ) : null}
          {plan.risks.length ? (
            <Card tone="warning">
              <Txt variant="heading">{t("Details to review", "تفاصيل للمراجعة")}</Txt>
              {plan.risks.map((risk, index) => (
                <Txt key={index}>{risk}</Txt>
              ))}
            </Card>
          ) : null}
          {plan.nextActions.length ? (
            <Card>
              <Txt variant="heading">{t("Next actions", "الخطوات التالية")}</Txt>
              {plan.nextActions.map((action, index) => (
                <Txt key={index}>
                  {index + 1}. {action}
                </Txt>
              ))}
            </Card>
          ) : null}
        </>
      ) : (
        <>
          <Row style={{ justifyContent: "space-between" }}>
            <Txt variant="meta" muted>
              {visible.length} / {rows.length} {t("ideas", "فكرة")}
              {day !== null || format || status || search ? ` · ${t("Filtered", "تصفية مفعّلة")}` : ""}
            </Txt>
            <TextAction icon={SlidersHorizontal} label={t("Filters", "المرشحات")} onPress={() => setFiltersOpen(true)} />
          </Row>
          {create.isError ? <Notice error>{errorMessage(create.error, t)}</Notice> : null}
          {visible.length === 0 ? (
            <Card>
              <Txt>{t("No items match these filters.", "لا توجد عناصر تطابق هذه المرشحات.")}</Txt>
              <Button
                secondary
                label={t("Show the full plan", "عرض الخطة كاملة")}
                onPress={() => {
                  setDay(null);
                  setStatus(null);
                  setFormat(null);
                  setSearch("");
                }}
              />
            </Card>
          ) : null}
          {visible.map((row) => (
            <View key={row.key} style={{ gap: 8 }}>
              <Txt variant="label">
                {new Date(row.date).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Bahrain" })} ·{" "}
                {t("Week", "الأسبوع")} {row.week}
              </Txt>
              <Txt variant="meta" muted>
                {row.focus}
              </Txt>
              {row.item ? (
                <ContentCard item={row.item} />
              ) : (
                <Card>
                  <Txt variant="heading">{row.post.title}</Txt>
                  <Row>
                    <Txt variant="meta">{typeLabel(row.type, t)}</Txt>
                    <StatusBadge status="IDEA" />
                  </Row>
                  <Txt>{row.post.description}</Txt>
                  <Txt variant="meta" muted>
                    {row.post.goal} · {row.post.contentPillar}
                  </Txt>
                  <Button
                    busy={create.isPending && create.variables?.week === row.week && create.variables.actionIndex === row.actionIndex}
                    disabled={create.isPending}
                    label={t("Prepare draft", "إعداد المسودة")}
                    onPress={() => create.mutate({ week: row.week, actionIndex: row.actionIndex })}
                  />
                </Card>
              )}
            </View>
          ))}
        </>
      )}
      <Sheet title={t("Filter campaign", "تصفية الحملة")} visible={filtersOpen} onClose={() => setFiltersOpen(false)}>
        <Field label={t("Search the campaign", "البحث في الحملة")} value={search} onChangeText={setSearch} />
        <Disclosure title={t("Status", "الحالة")} summary={status ? statusLabel(status, t) : t("All", "الكل")}>
          <ListGroup>
            <ListRow label={`${t("All", "الكل")} · ${rows.length}`} selected={status === null} onPress={() => setStatus(null)} />
            {states
              .filter((state) => rows.some((row) => row.status === state))
              .map((state) => (
                <ListRow
                  key={state}
                  label={`${state === "APPROVED" ? t("Ready", "جاهز") : statusLabel(state, t)} · ${rows.filter((row) => row.status === state).length}`}
                  selected={status === state}
                  onPress={() => setStatus(state)}
                />
              ))}
          </ListGroup>
        </Disclosure>
        <Disclosure title={t("Format", "النوع")} summary={format ? typeLabel(format, t) : t("All formats", "كل الأنواع")}>
          <ListGroup>
            <ListRow label={t("All formats", "كل الأنواع")} selected={format === null} onPress={() => setFormat(null)} />
            {(["POST", "CAROUSEL", "REEL", "STORY"] as const).map((type, index) => (
              <ListRow key={type} last={index === 3} label={typeLabel(type, t)} selected={format === type} onPress={() => setFormat(type)} />
            ))}
          </ListGroup>
        </Disclosure>
        <Disclosure title={t("Day", "اليوم")} summary={day === null ? t("All days", "كل الأيام") : String(day)}>
          <ListGroup>
            <ListRow label={t("All days", "كل الأيام")} selected={day === null} onPress={() => setDay(null)} />
            {days.map((value, index) => (
              <ListRow
                key={value}
                last={index === days.length - 1}
                label={new Date(rows.find((row) => row.day === value)!.date).toLocaleDateString(locale, {
                  timeZone: "Asia/Bahrain",
                  day: "numeric",
                  month: "short"
                })}
                selected={day === value}
                onPress={() => setDay(value)}
              />
            ))}
          </ListGroup>
        </Disclosure>
        <TextAction
          label={t("Reset filters", "مسح المرشحات")}
          onPress={() => {
            setDay(null);
            setStatus(null);
            setFormat(null);
            setSearch("");
          }}
        />
        <Button label={t("Show plan", "عرض الخطة")} onPress={() => setFiltersOpen(false)} />
      </Sheet>
    </Screen>
  );
}
