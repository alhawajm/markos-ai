"use client";
import { revisionNotice } from "./content-studio-draft-state";
import { MarkosAiIcon } from "./markos-ai-icon";

import Link from "next/link";
import { type KeyboardEvent, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, LazyMotion, MotionConfig, useIsPresent, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  LayoutGrid,
  List,
  PanelRightOpen,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Video as VideoIcon,
  X
} from "lucide-react";
import type { CalendarSummary, ContentRecord, ContentStatus, ContentType, Locale, MediaAssetRecord } from "@markos/shared-types";
import { useMarkosClient, useMarkosSession } from "./browser-session";
import { contentStatusBadgeClass, contentStatusDotClass, contentStatusLabel } from "./content-status";
import { PublishTimeFields } from "./publish-time-fields";
import { ContentStatusBadge } from "./content-status-badge";
import { useModalDialog } from "./use-modal-dialog";
import {
  calendarBackdropVariants,
  calendarDayVariants,
  calendarFocusVariants,
  calendarLayoutTransition,
  calendarRecordDetailVariants,
  calendarRecordFocusVariants,
  type CalendarMotionIntent
} from "./calendar-motion";

const loadCalendarMotionFeatures = () => import("./calendar-motion-features").then((module) => module.default);

const BAHRAIN_TIME_ZONE = "Asia/Bahrain";
const BAHRAIN_UTC_OFFSET = "+03:00";

type CalendarView = "month" | "week";
type CalendarLayer = "overview" | "day" | "record";
type CalendarFilter = "draft" | "ready" | "scheduled" | "published" | "failed" | null;
type CalendarNotice = { text: string; tone: "error" | "success" };
type CalendarMotionKind = CalendarMotionIntent | "day-to-calendar" | "deep-link" | "record-to-calendar";
type CalendarMotionState = "entering" | "exiting" | "reduced" | "settled";

interface CalendarUrlState {
  activeFilter: CalendarFilter;
  anchorDateKey: string;
  contentTypeFilter?: ContentType | null;
  layer: CalendarLayer;
  selectedDateKey: string;
  selectedRecordId: string | null;
  view: CalendarView;
}

interface CalendarCopy {
  addContent: string;
  all: string;
  allContentTypes: string;
  allTimes: string;
  backToCalendar: string;
  backToDay: string;
  cancel: string;
  cancelConfirm: string;
  cancelSchedule: string;
  calendarTitle: string;
  close: string;
  contentType: string;
  details: string;
  draft: string;
  emptyDay: string;
  failed: string;
  loading: string;
  loadMore: string;
  loadingMore: string;
  month: string;
  nextDay: string;
  openDay: string;
  openEditor: string;
  previousDay: string;
  planned: string;
  published: string;
  ready: string;
  refresh: string;
  reschedule: string;
  saveNewTime: string;
  schedule: string;
  schedulePost: string;
  scheduled: string;
  scheduledThisWeek: string;
  today: string;
  unscheduled: string;
  unscheduledDescription: string;
  unscheduledEmpty: string;
  updated: string;
  viewInsights: string;
  week: string;
}

export function CalendarPanel({ locale }: { locale: Locale }) {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={loadCalendarMotionFeatures} strict>
        <CalendarPanelContent locale={locale} />
      </LazyMotion>
    </MotionConfig>
  );
}

function CalendarPanelContent({ locale }: { locale: Locale }) {
  const session = useMarkosSession();
  const client = useMarkosClient(locale);
  const shouldReduceMotion = useReducedMotion();
  const copy = calendarCopy(locale);
  const todayKey = bahrainDateKey(new Date());
  const [view, setView] = useState<CalendarView>("week");
  const [layer, setLayer] = useState<CalendarLayer>("overview");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<CalendarFilter>(null);
  const [contentTypeFilter, setContentTypeFilter] = useState<ContentType | null>(null);
  const [anchorDateKey, setAnchorDateKey] = useState(todayKey);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [records, setRecords] = useState<ContentRecord[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAssetRecord[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [scheduleValue, setScheduleValue] = useState(defaultScheduleInput());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelConfirmation, setShowCancelConfirmation] = useState(false);
  const [showUnscheduled, setShowUnscheduled] = useState(false);
  const [unscheduledTotal, setUnscheduledTotal] = useState(0);
  const [unscheduledNextOffset, setUnscheduledNextOffset] = useState<number | null>(null);
  const [loadingMoreUnscheduled, setLoadingMoreUnscheduled] = useState(false);
  const [unscheduledError, setUnscheduledError] = useState<string | null>(null);
  const [summary, setSummary] = useState<CalendarSummary>({ needsAttention: 0, ready: 0, scheduledThisWeek: 0 });
  const [notice, setNotice] = useState<CalendarNotice | null>(null);
  const [motionKind, setMotionKind] = useState<CalendarMotionKind>("deep-link");
  const [motionState, setMotionState] = useState<CalendarMotionState>("settled");
  const focusDialogRef = useRef<HTMLElement | null>(null);
  const cancelDialogRef = useRef<HTMLElement | null>(null);
  const restoreOverviewFocusRef = useRef<HTMLElement | null>(null);
  const overviewFallbackFocusRef = useRef<HTMLHeadingElement | null>(null);
  const cancelTriggerRef = useRef<HTMLElement | null>(null);
  const motionIntentRef = useRef<CalendarMotionKind | null>(null);
  const transitionInProgressRef = useRef(false);
  const previousLayerRef = useRef<CalendarLayer>("overview");
  const historyPreparedRef = useRef(false);

  useEffect(() => {
    function syncFromUrl() {
      const next = readCalendarUrlState(window.location.search, todayKey);
      setView(next.view);
      setLayer(next.layer);
      setActiveFilter(next.activeFilter);
      setContentTypeFilter(next.contentTypeFilter ?? null);
      setAnchorDateKey(next.anchorDateKey);
      setSelectedDateKey(next.selectedDateKey);
      setSelectedRecordId(next.selectedRecordId);
    }

    const initial = readCalendarUrlState(window.location.search, todayKey);
    syncFromUrl();

    if (!historyPreparedRef.current) {
      const overviewState: CalendarUrlState = {
        ...initial,
        layer: "overview",
        selectedDateKey: initial.anchorDateKey,
        selectedRecordId: null
      };
      writeCalendarUrl(overviewState, "replace", 0);

      if (initial.layer !== "overview") {
        const dayState: CalendarUrlState = { ...initial, layer: "day", selectedRecordId: null };
        writeCalendarUrl(dayState, "push", 1);
        if (initial.layer === "record") writeCalendarUrl(initial, "push", 2);
      }

      historyPreparedRef.current = true;
    }

    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, [todayKey]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), notice.tone === "success" ? 4_500 : 8_000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const weekStartKey = startOfWeek(anchorDateKey);
  const weekDateKeys = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(weekStartKey, index)), [weekStartKey]);
  const monthStartKey = `${anchorDateKey.slice(0, 7)}-01`;
  const monthDateKeys = useMemo(() => calendarMonthGrid(monthStartKey), [monthStartKey]);
  const queryDateKeys = view === "week" ? weekDateKeys : monthDateKeys;
  const queryFrom = queryDateKeys[0] ?? anchorDateKey;
  const queryTo = queryDateKeys.at(-1) ?? anchorDateKey;

  const refresh = useCallback(async () => {
    if (!session) return;

    setLoading(true);

    try {
      const result = await client.calendar({
        from: queryFrom,
        to: queryTo,
        ...(activeFilter ? { statuses: calendarFilterStatuses(activeFilter) } : {}),
        ...(contentTypeFilter ? { contentTypes: [contentTypeFilter] } : {}),
        unscheduledLimit: 12,
        unscheduledOffset: 0
      });
      const nextRecords = [...result.items, ...result.unscheduled.items];
      setRecords(nextRecords);
      setMediaAssets(result.mediaAssets);
      setSummary(result.summary);
      setUnscheduledTotal(result.unscheduled.total);
      setUnscheduledNextOffset(result.unscheduled.nextOffset ?? null);
      setSelectedRecordId((current) => (current && nextRecords.some((record) => record.id === current) ? current : null));
    } catch (error) {
      setNotice({ text: calendarError(error, locale), tone: "error" });
    } finally {
      setLoading(false);
    }
  }, [activeFilter, client, contentTypeFilter, locale, queryFrom, queryTo, session, setNotice]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useLayoutEffect(() => {
    const previousLayer = previousLayerRef.current;
    const explicitIntent = motionIntentRef.current;
    motionIntentRef.current = null;
    previousLayerRef.current = layer;

    const inferredIntent: CalendarMotionKind | null =
      previousLayer === "record" && layer === "day"
        ? "record-to-day"
        : previousLayer === "day" && layer === "record"
          ? "day-to-record"
          : previousLayer !== "overview" && layer === "overview"
            ? `${previousLayer}-to-calendar`
            : null;
    const intent = explicitIntent ?? inferredIntent;

    if (!intent) {
      if (layer !== "overview") {
        transitionInProgressRef.current = false;
        setMotionKind("deep-link");
        setMotionState("settled");
      }
      return;
    }

    transitionInProgressRef.current = !shouldReduceMotion;
    setMotionKind(intent);
    setMotionState(shouldReduceMotion ? "reduced" : layer === "overview" ? "exiting" : "entering");
  }, [layer, selectedDateKey, selectedRecordId, shouldReduceMotion]);

  useEffect(() => {
    if (layer !== "overview") {
      window.requestAnimationFrame(() => focusDialogRef.current?.focus());
    }
  }, [layer]);

  useEffect(() => {
    if (shouldReduceMotion || motionState === "reduced" || motionState === "settled") return;
    const timeout = window.setTimeout(() => {
      transitionInProgressRef.current = false;
      setMotionState("settled");
    }, 320);
    return () => window.clearTimeout(timeout);
  }, [motionState, shouldReduceMotion]);

  useLayoutEffect(() => {
    if (!showCancelConfirmation) return;
    cancelDialogRef.current?.focus();
  }, [showCancelConfirmation]);

  const selectedRecord = records.find((record) => record.id === selectedRecordId) ?? null;

  useEffect(() => {
    if (loading || layer !== "record" || selectedRecord) return;

    transitionInProgressRef.current = !shouldReduceMotion;
    motionIntentRef.current = "record-to-day";
    setSelectedRecordId(null);
    setLayer("day");
    writeCalendarUrl(
      { activeFilter, anchorDateKey: selectedDateKey, layer: "day", selectedDateKey, selectedRecordId: null, view },
      "replace",
      Math.max(0, calendarHistoryDepth() - 1)
    );
  }, [activeFilter, layer, loading, selectedDateKey, selectedRecord, selectedRecordId, shouldReduceMotion, view]);

  useEffect(() => {
    setScheduleValue(defaultScheduleInput(selectedRecord?.scheduledAt ?? selectedRecord?.plannedAt));
    setShowCancelConfirmation(false);
  }, [selectedRecord?.id, selectedRecord?.plannedAt, selectedRecord?.scheduledAt]);

  const mediaById = useMemo(() => new Map(mediaAssets.map((asset) => [asset.id, asset])), [mediaAssets]);
  const recordsByDate = useMemo(() => groupCalendarRecords(records), [records]);
  const filteredRecords = useMemo(
    () => records.filter((record) => matchesCalendarFilter(record, activeFilter) && (!contentTypeFilter || record.contentType === contentTypeFilter)),
    [activeFilter, contentTypeFilter, records]
  );
  const overviewRecordsByDate = useMemo(() => groupCalendarRecords(filteredRecords), [filteredRecords]);
  const unscheduledRecords = useMemo(
    () =>
      filteredRecords
        .filter(
          (record) => calendarPlacementInstant(record) === null && (record.status === "DRAFT" || record.status === "IN_REVIEW" || record.status === "APPROVED")
        )
        .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt)),
    [filteredRecords]
  );
  const selectedDayRecords = overviewRecordsByDate.get(selectedDateKey) ?? [];
  const scheduledThisWeek = summary.scheduledThisWeek;
  const readyCount = summary.ready;
  const failedCount = summary.needsAttention;

  async function loadMoreUnscheduled() {
    if (unscheduledNextOffset === null || loadingMoreUnscheduled) return;

    setUnscheduledError(null);
    setLoadingMoreUnscheduled(true);
    try {
      const result = await client.calendar({
        from: queryFrom,
        to: queryTo,
        ...(activeFilter ? { statuses: calendarFilterStatuses(activeFilter) } : {}),
        ...(contentTypeFilter ? { contentTypes: [contentTypeFilter] } : {}),
        unscheduledLimit: 12,
        unscheduledOffset: unscheduledNextOffset
      });
      setRecords((current) => mergeRecords(current, result.unscheduled.items));
      setMediaAssets((current) => mergeMediaAssets(current, result.mediaAssets));
      setUnscheduledTotal(result.unscheduled.total);
      setUnscheduledNextOffset(result.unscheduled.nextOffset ?? null);
    } catch (error) {
      setUnscheduledError(calendarError(error, locale));
    } finally {
      setLoadingMoreUnscheduled(false);
    }
  }

  function rememberOverviewFocus(origin?: HTMLElement | null) {
    if (layer !== "overview") return;
    restoreOverviewFocusRef.current = origin ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  }

  function beginCalendarMotion(intent: CalendarMotionKind): boolean {
    if (transitionInProgressRef.current) return false;
    transitionInProgressRef.current = !shouldReduceMotion;
    motionIntentRef.current = intent;
    return true;
  }

  function openDay(dateKey: string, origin?: HTMLElement | null) {
    if (!beginCalendarMotion("calendar-to-day")) return;
    rememberOverviewFocus(origin);
    setSelectedDateKey(dateKey);
    setAnchorDateKey(dateKey);
    setSelectedRecordId(null);
    setLayer("day");
    writeCalendarUrl(
      { activeFilter, anchorDateKey: dateKey, layer: "day", selectedDateKey: dateKey, selectedRecordId: null, view },
      "push",
      calendarHistoryDepth() + 1
    );
  }

  function chooseRecord(record: ContentRecord, origin?: HTMLElement | null) {
    const intent = layer === "overview" ? "calendar-to-record" : layer === "day" ? "day-to-record" : "record-switch";
    if (!beginCalendarMotion(intent)) return;
    rememberOverviewFocus(origin);
    const recordDate = calendarDateKey(record) ?? selectedDateKey;
    setSelectedRecordId(record.id);
    setSelectedDateKey(recordDate);
    setAnchorDateKey(recordDate);
    setLayer("record");
    if (layer === "overview") {
      const currentDepth = calendarHistoryDepth();
      writeCalendarUrl(
        { activeFilter, anchorDateKey: recordDate, layer: "day", selectedDateKey: recordDate, selectedRecordId: null, view },
        "push",
        currentDepth + 1
      );
      writeCalendarUrl(
        { activeFilter, anchorDateKey: recordDate, layer: "record", selectedDateKey: recordDate, selectedRecordId: record.id, view },
        "push",
        currentDepth + 2
      );
      return;
    }

    writeCalendarUrl(
      { activeFilter, anchorDateKey: recordDate, layer: "record", selectedDateKey: recordDate, selectedRecordId: record.id, view },
      layer === "record" ? "replace" : "push",
      layer === "record" ? calendarHistoryDepth() : calendarHistoryDepth() + 1
    );
  }

  function closeDrillDown() {
    const depth = calendarHistoryDepth();
    const closingLayer = layer;
    const intent = closingLayer === "record" ? "record-to-calendar" : "day-to-calendar";
    if (!beginCalendarMotion(intent)) return;
    setMotionKind(intent);
    setMotionState(shouldReduceMotion ? "reduced" : "exiting");

    if (depth > 0) {
      window.history.go(-depth);
      return;
    }

    setSelectedRecordId(null);
    setLayer("overview");
    writeCalendarUrl({ activeFilter, anchorDateKey, layer: "overview", selectedDateKey: anchorDateKey, selectedRecordId: null, view }, "replace", 0);
  }

  function backToDay() {
    if (!beginCalendarMotion("record-to-day")) return;
    if (calendarHistoryDepth() >= 2) {
      window.history.back();
      return;
    }

    setSelectedRecordId(null);
    setLayer("day");
    writeCalendarUrl({ activeFilter, anchorDateKey: selectedDateKey, layer: "day", selectedDateKey, selectedRecordId: null, view }, "replace", 0);
  }

  function navigateDay(direction: -1 | 1) {
    navigateDayTo(addDays(selectedDateKey, direction));
  }

  function navigateDayTo(next: string) {
    if (!beginCalendarMotion(layer === "record" ? "record-to-day" : "day-switch")) return;
    setSelectedDateKey(next);
    setAnchorDateKey(next);
    setSelectedRecordId(null);
    setLayer("day");
    writeCalendarUrl(
      { activeFilter, anchorDateKey: next, layer: "day", selectedDateKey: next, selectedRecordId: null, view },
      "replace",
      calendarHistoryDepth()
    );
  }

  function changeFilter(nextFilter: CalendarFilter, nextType = contentTypeFilter) {
    setContentTypeFilter(nextType);
    setActiveFilter(nextFilter);
    setSelectedRecordId(null);
    setLayer("overview");
    writeCalendarUrl(
      { activeFilter: nextFilter, contentTypeFilter: nextType, anchorDateKey, layer: "overview", selectedDateKey: anchorDateKey, selectedRecordId: null, view },
      "replace",
      0
    );
  }

  function closeCancelConfirmation() {
    setShowCancelConfirmation(false);
    window.requestAnimationFrame(() => cancelTriggerRef.current?.focus());
  }

  function requestScheduleCancellation(origin: HTMLButtonElement) {
    cancelTriggerRef.current = origin;
    setShowCancelConfirmation(true);
  }

  function upsertRecord(record: ContentRecord) {
    const previous = records.find((item) => item.id === record.id);
    setRecords((current) => {
      const index = current.findIndex((item) => item.id === record.id);
      if (index === -1) return [record, ...current];
      const next = [...current];
      next[index] = record;
      return next;
    });
    if (previous && (!contentTypeFilter || record.contentType === contentTypeFilter)) {
      setSummary((current) => ({
        needsAttention: Math.max(0, current.needsAttention + Number(record.status === "FAILED") - Number(previous.status === "FAILED")),
        ready: Math.max(0, current.ready + Number(record.status === "APPROVED") - Number(previous.status === "APPROVED")),
        scheduledThisWeek: Math.max(0, current.scheduledThisWeek + Number(isScheduledInWeek(record, todayKey)) - Number(isScheduledInWeek(previous, todayKey)))
      }));
    }
    setSelectedRecordId(record.id);
  }

  async function saveSchedule() {
    if (!selectedRecord || !["APPROVED", "FAILED", "SCHEDULED"].includes(selectedRecord.status)) return;

    setSaving(true);
    setNotice(null);

    try {
      const scheduledAt = bahrainInputToIso(scheduleValue);
      const updated =
        selectedRecord.status === "APPROVED"
          ? await client.scheduleContent(selectedRecord.id, scheduledAt, selectedRecord.revision)
          : await client.rescheduleContent(selectedRecord.id, scheduledAt, selectedRecord.revision);
      upsertRecord(updated);
      const newDateKey = calendarDateKey(updated);
      if (newDateKey) {
        setSelectedDateKey(newDateKey);
        setAnchorDateKey(newDateKey);
        writeCalendarUrl(
          { activeFilter, anchorDateKey: newDateKey, layer: "record", selectedDateKey: newDateKey, selectedRecordId: updated.id, view },
          "replace",
          calendarHistoryDepth()
        );
      }
      setNotice({
        text:
          locale === "ar"
            ? `تم حفظ الموعد في MARKOS: ${formatCalendarDateTime(updated.scheduledAt ?? scheduledAt, locale)}.`
            : `Saved in MARKOS for ${formatCalendarDateTime(updated.scheduledAt ?? scheduledAt, locale)}.`,
        tone: "success"
      });
    } catch (error) {
      setNotice({ text: calendarError(error, locale), tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function cancelSchedule() {
    if (!selectedRecord || selectedRecord.status !== "SCHEDULED") return;

    setCancelling(true);
    setNotice(null);

    try {
      const updated = await client.unscheduleContent(selectedRecord.id, selectedRecord.revision);
      upsertRecord(updated);
      setUnscheduledTotal((current) => current + 1);
      const nextFilter = activeFilter === "scheduled" ? null : activeFilter;
      transitionInProgressRef.current = !shouldReduceMotion;
      motionIntentRef.current = "record-to-day";
      setShowUnscheduled(true);
      setShowCancelConfirmation(false);

      const dayState: CalendarUrlState = {
        activeFilter: nextFilter,
        anchorDateKey: selectedDateKey,
        layer: "day",
        selectedDateKey,
        selectedRecordId: null,
        view
      };
      const historyDepth = calendarHistoryDepth();
      if (historyDepth > 0 && nextFilter !== activeFilter) {
        window.addEventListener(
          "popstate",
          () => {
            writeCalendarUrl({ ...dayState, layer: "overview", selectedDateKey: dayState.anchorDateKey }, "replace", 0);
            writeCalendarUrl(dayState, "push", 1);
            setActiveFilter(nextFilter);
            setSelectedRecordId(null);
            setLayer("day");
            setSelectedDateKey(dayState.selectedDateKey);
          },
          { once: true }
        );
        window.history.go(-historyDepth);
      } else if (historyDepth >= 2) {
        window.history.back();
      } else {
        setActiveFilter(nextFilter);
        setSelectedRecordId(null);
        setLayer("day");
        writeCalendarUrl(dayState, "replace", 0);
      }
      setNotice({
        text:
          locale === "ar"
            ? "أُلغي الموعد. أصبح المنشور جاهزاً ونُقل إلى قائمة غير المجدول."
            : "Schedule cancelled. The post is Ready and has moved to Unscheduled.",
        tone: "success"
      });
    } catch (error) {
      setNotice({ text: calendarError(error, locale), tone: "error" });
    } finally {
      setCancelling(false);
    }
  }

  function navigate(direction: -1 | 1) {
    const next = view === "week" ? addDays(anchorDateKey, direction * 7) : addMonths(anchorDateKey, direction);
    setAnchorDateKey(next);
    setSelectedDateKey(next);
    writeCalendarUrl({ activeFilter, anchorDateKey: next, layer: "overview", selectedDateKey: next, selectedRecordId: null, view }, "replace", 0);
  }

  function resetToToday() {
    const currentToday = bahrainDateKey(new Date());
    setAnchorDateKey(currentToday);
    setSelectedDateKey(currentToday);
    writeCalendarUrl(
      { activeFilter, anchorDateKey: currentToday, layer: "overview", selectedDateKey: currentToday, selectedRecordId: null, view },
      "replace",
      0
    );
  }

  function changeView(nextView: CalendarView) {
    setView(nextView);
    writeCalendarUrl({ activeFilter, anchorDateKey, layer: "overview", selectedDateKey: anchorDateKey, selectedRecordId: null, view: nextView }, "replace", 0);
  }

  function settleCalendarMotion() {
    transitionInProgressRef.current = false;
    if (!shouldReduceMotion) setMotionState("settled");
  }

  function restoreOverviewFocus() {
    transitionInProgressRef.current = false;
    setMotionState("settled");
    window.requestAnimationFrame(() => {
      const previousControl = restoreOverviewFocusRef.current;
      if (previousControl?.isConnected) previousControl.focus();
      else overviewFallbackFocusRef.current?.focus();
    });
  }

  return (
    <section className={`relative ${layer === "overview" ? "" : "min-h-[calc(100dvh-3rem)]"}`} data-calendar-layer={layer}>
      <m.div
        animate={layer === "overview" ? { opacity: 1 } : { opacity: 0.5 }}
        aria-hidden={layer !== "overview"}
        className={`space-y-4 ${layer === "overview" ? "" : "pointer-events-none select-none"}`}
        initial={false}
        inert={layer === "overview" ? undefined : true}
        transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
      >
        <section className="sunlit-panel overflow-hidden rounded-[1.75rem] px-4 py-3.5 sm:px-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <h1
              className="font-display text-2xl font-bold tracking-[-.035em] text-[var(--sunlit-ink)] outline-none sm:text-3xl rtl:tracking-normal"
              ref={overviewFallbackFocusRef}
              tabIndex={-1}
            >
              {copy.calendarTitle}
            </h1>
            <div className="flex flex-wrap gap-2 lg:justify-end">
              <button
                aria-label={`${copy.unscheduled} · ${formatCompactCount(unscheduledTotal, locale)}`}
                aria-controls="calendar-unscheduled-drawer"
                aria-expanded={showUnscheduled}
                className="sunlit-secondary inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold"
                onClick={() => setShowUnscheduled(true)}
                type="button"
              >
                <PanelRightOpen size={17} />
                {copy.unscheduled}
                <span className="rounded-lg bg-[var(--sunlit-paper-deep)] px-2 py-1 text-xs leading-none text-[var(--sunlit-ink-soft)]">
                  {formatCompactCount(unscheduledTotal, locale)}
                </span>
              </button>
              <button
                className="sunlit-secondary inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold"
                onClick={() => void refresh()}
                type="button"
              >
                <RefreshCw className={loading ? "animate-spin" : ""} size={17} /> {copy.refresh}
              </button>
              <Link
                className="sunlit-primary inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold"
                href={`/${locale}/app/content-studio`}
              >
                <Plus size={18} /> {copy.addContent}
              </Link>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-2 md:hidden">
            <button
              type="button"
              className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl bg-[var(--surface-muted)] px-3 text-sm font-semibold md:hidden"
              aria-controls="calendar-filter-fields"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <span>
                {[
                  locale === "ar" ? "الفلاتر" : "Filters",
                  activeFilter && calendarFilterOptions(copy, locale).find((o) => o.value === activeFilter)?.label,
                  contentTypeFilter && contentTypeName(contentTypeFilter, locale)
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <span aria-hidden="true">{filtersOpen ? "−" : "+"}</span>
            </button>
            {activeFilter || contentTypeFilter ? (
              <button type="button" className="min-h-11 shrink-0 px-2 text-sm font-semibold text-[var(--link)]" onClick={() => changeFilter(null, null)}>
                {locale === "ar" ? "مسح الفلاتر" : "Clear filters"}
              </button>
            ) : null}
          </div>
          <div
            id="calendar-filter-fields"
            className={
              (filtersOpen ? "flex" : "hidden md:flex") +
              " mt-3 flex-col gap-3 border-t border-[var(--sunlit-line)] pt-3 xl:flex-row xl:items-center xl:justify-between"
            }
          >
            <div aria-label={locale === "ar" ? "تصفية حالة المحتوى" : "Filter by content status"} className="flex flex-wrap gap-1.5" role="group">
              {calendarFilterOptions(copy, locale).map((option) => {
                const selected = activeFilter === option.value;
                const status = calendarFilterStatus(option.value);
                const metric =
                  option.value === "scheduled"
                    ? {
                        ariaLabel: `${option.label} · ${scheduledThisWeek} ${copy.scheduledThisWeek}`,
                        scope: locale === "ar" ? "هذا الأسبوع" : "this week",
                        value: scheduledThisWeek
                      }
                    : option.value === "ready"
                      ? { ariaLabel: `${option.label} · ${readyCount}`, value: readyCount }
                      : option.value === "failed"
                        ? { ariaLabel: `${option.label} · ${failedCount}`, value: failedCount }
                        : null;
                return (
                  <button
                    aria-label={metric?.ariaLabel}
                    aria-pressed={selected}
                    data-calendar-status={status ?? undefined}
                    className={
                      selected
                        ? "inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--primary)] px-3 text-base font-semibold text-[var(--on-primary)]"
                        : "inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--sunlit-line)] bg-[var(--surface)] px-3 text-base font-bold text-[var(--sunlit-ink-soft)] hover:border-[var(--lavender)]"
                    }
                    key={option.value ?? "all"}
                    onClick={() => changeFilter(selected ? null : option.value)}
                    type="button"
                  >
                    {status ? <span aria-hidden="true" className={`h-2 w-2 rounded-full ${statusDotClass(status)}`} /> : null}
                    {option.label}
                    {metric && status ? (
                      <span
                        aria-hidden="true"
                        className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-sm font-semibold leading-none ${
                          selected ? "bg-[color-mix(in_srgb,var(--on-primary)_12%,transparent)] text-[var(--on-primary)]" : statusBadgeClass(status)
                        }`}
                      >
                        {formatCompactCount(metric.value, locale)}
                        {metric.scope ? <span className="font-semibold opacity-75">{metric.scope}</span> : null}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <label className="flex min-w-52 items-center gap-2 text-base font-semibold text-[var(--sunlit-muted)]">
              <span className="shrink-0">{copy.contentType}</span>
              <select
                aria-label={copy.contentType}
                className="sunlit-field min-h-11 min-w-0 flex-1 rounded-xl px-3 text-base font-bold text-[var(--sunlit-ink)] outline-none"
                id="calendar-content-type-filter"
                name="calendar-content-type"
                onChange={(event) => changeFilter(activeFilter, event.target.value ? (event.target.value as ContentType) : null)}
                value={contentTypeFilter ?? ""}
              >
                <option value="">{copy.allContentTypes}</option>
                {(["POST", "CAROUSEL", "STORY", "REEL"] as ContentType[]).map((contentType) => (
                  <option key={contentType} value={contentType}>
                    {contentTypeName(contentType, locale)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="sunlit-panel min-w-0 rounded-[1.75rem] p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <h2 className="text-xl font-bold text-[var(--sunlit-ink)] sm:text-2xl">
              {view === "week" ? formatWeekRange(weekDateKeys, locale) : formatMonthLabel(monthStartKey, locale)}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button className="sunlit-secondary inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold" onClick={resetToToday} type="button">
                {copy.today}
              </button>
              <div className="flex rounded-xl border border-[var(--sunlit-line)] bg-[var(--surface)] p-1">
                <button
                  aria-label={locale === "ar" ? "الفترة السابقة" : "Previous period"}
                  className="grid h-11 w-11 place-items-center rounded-lg text-[var(--sunlit-ink-soft)] hover:bg-[var(--accent-soft)]"
                  onClick={() => navigate(-1)}
                  type="button"
                >
                  {locale === "ar" ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
                </button>
                <button
                  aria-label={locale === "ar" ? "الفترة التالية" : "Next period"}
                  className="grid h-11 w-11 place-items-center rounded-lg text-[var(--sunlit-ink-soft)] hover:bg-[var(--accent-soft)]"
                  onClick={() => navigate(1)}
                  type="button"
                >
                  {locale === "ar" ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
                </button>
              </div>
              <div
                className="flex rounded-xl border border-[var(--sunlit-line)] bg-[var(--surface)] p-1"
                role="group"
                aria-label={locale === "ar" ? "طريقة عرض التقويم" : "Calendar view"}
              >
                <button
                  aria-pressed={view === "week"}
                  className={
                    view === "week"
                      ? "flex min-h-11 items-center gap-2 rounded-lg bg-[var(--primary)] px-3 text-xs font-semibold text-[var(--on-primary)]"
                      : "flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-medium text-[var(--sunlit-muted)]"
                  }
                  onClick={() => changeView("week")}
                  type="button"
                >
                  <List size={15} /> {copy.week}
                </button>
                <button
                  aria-pressed={view === "month"}
                  className={
                    view === "month"
                      ? "flex min-h-11 items-center gap-2 rounded-lg bg-[var(--primary)] px-3 text-xs font-semibold text-[var(--on-primary)]"
                      : "flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-medium text-[var(--sunlit-muted)]"
                  }
                  onClick={() => changeView("month")}
                  type="button"
                >
                  <LayoutGrid size={15} /> {copy.month}
                </button>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="mt-6 grid min-h-64 place-items-center rounded-2xl bg-[var(--sunlit-paper)] text-sm font-semibold text-[var(--sunlit-muted)]">
              {copy.loading}
            </div>
          ) : view === "week" ? (
            <div className="mt-4 grid gap-3 md:grid-cols-7">
              {weekDateKeys.map((dateKey) => (
                <CalendarDayColumn
                  dateKey={dateKey}
                  key={dateKey}
                  locale={locale}
                  onChooseDate={(origin) => openDay(dateKey, origin)}
                  onChooseRecord={chooseRecord}
                  openDayLabel={copy.openDay}
                  records={overviewRecordsByDate.get(dateKey) ?? []}
                  selectedDateKey={selectedDateKey}
                  shouldReduceMotion={shouldReduceMotion ?? false}
                  todayKey={todayKey}
                />
              ))}
            </div>
          ) : (
            <MonthOverview
              anchorMonthKey={monthStartKey}
              dateKeys={monthDateKeys}
              locale={locale}
              onChooseDate={openDay}
              recordsByDate={overviewRecordsByDate}
              selectedDateKey={selectedDateKey}
              shouldReduceMotion={shouldReduceMotion ?? false}
              todayKey={todayKey}
            />
          )}
        </section>
      </m.div>

      <AnimatePresence initial={false}>
        {showUnscheduled ? (
          <UnscheduledDrawer
            copy={copy}
            error={unscheduledError}
            hasMore={unscheduledNextOffset !== null}
            loadingMore={loadingMoreUnscheduled}
            locale={locale}
            onClose={() => {
              setShowUnscheduled(false);
              setUnscheduledError(null);
            }}
            onLoadMore={() => void loadMoreUnscheduled()}
            records={unscheduledRecords}
            restoreFocusRef={layer === "overview" ? undefined : focusDialogRef}
            shouldReduceMotion={shouldReduceMotion ?? false}
            total={unscheduledTotal}
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence initial={false} onExitComplete={restoreOverviewFocus}>
        {layer !== "overview" ? (
          <m.div
            className="absolute inset-0 z-20 flex items-start justify-center rounded-[2rem] p-3 sm:p-5 lg:p-7"
            data-calendar-motion="focus-overlay"
            key="calendar-focus-overlay"
          >
            <m.div
              animate="enter"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[2rem] bg-[var(--surface-muted)]"
              data-calendar-motion="focus-backdrop"
              exit="exit"
              initial={shouldReduceMotion ? false : "initial"}
              transition={shouldReduceMotion ? { duration: 0 } : calendarLayoutTransition}
              variants={calendarBackdropVariants}
            />
            <m.section
              animate="enter"
              aria-labelledby="calendar-focus-title"
              aria-modal="true"
              className={`sunlit-panel relative z-10 max-h-[calc(100vh-7rem)] w-full max-w-[1180px] rounded-[2rem] p-4 shadow-[var(--shadow-md)] outline-none sm:p-6 ${
                layer === "record" ? "overflow-y-auto lg:overflow-hidden" : "overflow-y-auto"
              }`}
              data-calendar-motion="focus-surface"
              data-calendar-motion-kind={motionKind}
              data-calendar-motion-state={motionState}
              exit="exit"
              initial={shouldReduceMotion ? false : "initial"}
              onAnimationComplete={settleCalendarMotion}
              onKeyDown={(event) => handleFocusDialogKeyDown(event, layer, backToDay, closeDrillDown)}
              ref={focusDialogRef}
              role="dialog"
              tabIndex={-1}
              transition={shouldReduceMotion ? { duration: 0 } : calendarLayoutTransition}
              variants={calendarFocusVariants}
            >
              <AnimatePresence initial={false} mode="popLayout">
                {layer === "record" && selectedRecord ? (
                  <m.div
                    animate="enter"
                    exit="exit"
                    initial={shouldReduceMotion ? false : "initial"}
                    key="calendar-record-focus"
                    onAnimationComplete={settleCalendarMotion}
                    transition={shouldReduceMotion ? { duration: 0 } : calendarLayoutTransition}
                    variants={calendarRecordFocusVariants}
                  >
                    <CalendarRecordFocus
                      copy={copy}
                      dateKey={selectedDateKey}
                      locale={locale}
                      mediaById={mediaById}
                      onBackToCalendar={closeDrillDown}
                      onBackToDay={backToDay}
                      onCancelRequest={requestScheduleCancellation}
                      onChooseRecord={chooseRecord}
                      onClose={closeDrillDown}
                      onGoToday={() => navigateDayTo(todayKey)}
                      onMotionComplete={settleCalendarMotion}
                      onNavigate={navigateDay}
                      onSaveSchedule={() => void saveSchedule()}
                      record={selectedRecord}
                      records={selectedDayRecords}
                      saving={saving}
                      scheduleValue={scheduleValue}
                      setScheduleValue={setScheduleValue}
                      shouldReduceMotion={shouldReduceMotion ?? false}
                      todayKey={todayKey}
                    />
                  </m.div>
                ) : (
                  <m.div
                    animate="enter"
                    exit="exit"
                    initial={shouldReduceMotion ? false : "initial"}
                    key={`calendar-day-focus-${selectedDateKey}`}
                    onAnimationComplete={settleCalendarMotion}
                    transition={shouldReduceMotion ? { duration: 0 } : calendarLayoutTransition}
                    variants={calendarDayVariants}
                  >
                    <CalendarDayView
                      copy={copy}
                      dateKey={selectedDateKey}
                      locale={locale}
                      mediaById={mediaById}
                      onChooseRecord={chooseRecord}
                      onClose={closeDrillDown}
                      onGoToday={() => navigateDayTo(todayKey)}
                      onNavigate={navigateDay}
                      records={selectedDayRecords}
                      shouldReduceMotion={shouldReduceMotion ?? false}
                      todayKey={todayKey}
                    />
                  </m.div>
                )}
              </AnimatePresence>
            </m.section>
          </m.div>
        ) : null}
      </AnimatePresence>

      {showCancelConfirmation && selectedRecord?.status === "SCHEDULED" ? (
        <div
          aria-labelledby="calendar-cancel-title"
          aria-modal="true"
          className="fixed inset-0 z-[80] grid place-items-center bg-[var(--overlay)] p-5 backdrop-blur-sm"
          role="dialog"
        >
          <section
            className="sunlit-panel w-full max-w-md rounded-[1.75rem] p-6 shadow-2xl outline-none sm:p-7"
            onKeyDown={(event) => handleConfirmationKeyDown(event, closeCancelConfirmation)}
            ref={cancelDialogRef}
            tabIndex={-1}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[var(--sunlit-ink)]" id="calendar-cancel-title">
                  {copy.cancelConfirm}
                </h2>
              </div>
              <button
                aria-label={copy.close}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--sunlit-line)] text-[var(--sunlit-muted)]"
                onClick={closeCancelConfirmation}
                type="button"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mt-4 text-sm leading-6 text-[var(--sunlit-muted)]">{contentTitle(selectedRecord, locale)}</p>
            <p className="mt-3 text-sm leading-6 text-[var(--sunlit-ink-soft)]">
              {locale === "ar"
                ? "سيعود المحتوى إلى الحالة «جاهز» وينتقل إلى «غير المجدول». سيُحذف موعده المخطط وموعد نشره، مع الاحتفاظ بالنص والوسائط."
                : "The post will return to Ready and move to Unscheduled. Its planned date and publishing time will be cleared; its caption and media will stay saved."}
            </p>
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button className="sunlit-secondary min-h-11 rounded-xl px-5 text-sm font-semibold" onClick={closeCancelConfirmation} type="button">
                {copy.cancel}
              </button>
              <button
                className="min-h-11 rounded-xl bg-[var(--danger)] px-5 text-sm font-semibold text-[var(--on-danger)] disabled:opacity-60"
                disabled={cancelling}
                onClick={() => void cancelSchedule()}
                type="button"
              >
                {cancelling ? (locale === "ar" ? "جارٍ الإلغاء..." : "Cancelling...") : copy.cancelSchedule}
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {notice ? (
        <div
          aria-live={notice.tone === "error" ? "assertive" : "polite"}
          className={`fixed bottom-5 end-5 z-[90] flex w-[min(26rem,calc(100vw-2.5rem))] items-start gap-3 rounded-2xl border bg-[var(--surface)] p-4 shadow-[var(--shadow-md)] ${
            notice.tone === "error" ? "border-[var(--danger)]" : "border-[color-mix(in_srgb,var(--secondary)_38%,transparent)]"
          }`}
          role={notice.tone === "error" ? "alert" : "status"}
        >
          <span
            className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl ${
              notice.tone === "error" ? "bg-[var(--danger-soft)] text-[var(--danger)]" : "bg-[var(--sunlit-aqua-soft)] text-[var(--sunlit-aqua-dark)]"
            }`}
          >
            {notice.tone === "error" ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
          </span>
          <p className="min-w-0 flex-1 pt-1 text-sm font-semibold leading-6 text-[var(--sunlit-ink-soft)]">{notice.text}</p>
          <button
            aria-label={locale === "ar" ? "إخفاء الرسالة" : "Dismiss message"}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--sunlit-muted)] transition hover:bg-[var(--accent-soft)]"
            onClick={() => setNotice(null)}
            type="button"
          >
            <X size={16} />
          </button>
        </div>
      ) : null}
    </section>
  );
}

function CalendarRecordFocus({
  copy,
  dateKey,
  locale,
  mediaById,
  onBackToCalendar,
  onBackToDay,
  onCancelRequest,
  onChooseRecord,
  onClose,
  onGoToday,
  onMotionComplete,
  onNavigate,
  onSaveSchedule,
  record,
  records,
  saving,
  scheduleValue,
  setScheduleValue,
  shouldReduceMotion,
  todayKey
}: {
  copy: CalendarCopy;
  dateKey: string;
  locale: Locale;
  mediaById: Map<string, MediaAssetRecord>;
  onBackToCalendar: () => void;
  onBackToDay: () => void;
  onCancelRequest: (origin: HTMLButtonElement) => void;
  onChooseRecord: (record: ContentRecord, origin?: HTMLElement | null) => void;
  onClose: () => void;
  onGoToday: () => void;
  onMotionComplete: () => void;
  onNavigate: (direction: -1 | 1) => void;
  onSaveSchedule: () => void;
  record: ContentRecord;
  records: ContentRecord[];
  saving: boolean;
  scheduleValue: string;
  setScheduleValue: (value: string) => void;
  shouldReduceMotion: boolean;
  todayKey: string;
}) {
  const isPresent = useIsPresent();
  const media =
    record.mediaItems
      .flatMap((item) => (item.mediaAssetId ? [item.mediaAssetId] : []))
      .map((id) => mediaById.get(id))
      .find((asset): asset is MediaAssetRecord => asset !== undefined) ?? null;
  const temporalContext = calendarPlacementInstant(record) ?? record.updatedAt;

  return (
    <div
      aria-hidden={isPresent ? undefined : true}
      className={`grid min-w-0 lg:h-[calc(100dvh-10rem)] lg:min-h-[28rem] lg:grid-cols-[17rem_minmax(0,1fr)] lg:overflow-hidden ${
        isPresent ? "" : "pointer-events-none"
      }`}
      data-calendar-motion-part="record-focus"
      inert={isPresent ? undefined : true}
    >
      <m.aside
        className="min-w-0 border-b border-[var(--sunlit-line)] pb-5 lg:flex lg:min-h-0 lg:flex-col lg:border-b-0 lg:border-e lg:pe-5 lg:pb-0"
        data-calendar-motion-part="day-context"
        transition={shouldReduceMotion ? { duration: 0 } : calendarLayoutTransition}
      >
        <button
          className="sunlit-secondary inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold"
          onClick={onBackToCalendar}
          type="button"
        >
          {locale === "ar" ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          {copy.backToCalendar}
        </button>

        <div className="mt-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="sunlit-eyebrow">{formatWeekday(dateKey, locale)}</p>
            <h3 className="mt-1 text-xl font-bold leading-7 text-[var(--sunlit-ink)]">{formatCompactDate(dateKey, locale)}</h3>
            <p className="mt-1 text-xs font-medium text-[var(--sunlit-muted)]">{formatItemCount(records.length, locale)}</p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <button
              aria-label={copy.previousDay}
              className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--sunlit-line)] bg-[var(--surface)] text-[var(--sunlit-ink-soft)] hover:bg-[var(--accent-soft)]"
              onClick={() => onNavigate(-1)}
              type="button"
            >
              {locale === "ar" ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
            </button>
            <button
              aria-label={copy.nextDay}
              className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--sunlit-line)] bg-[var(--surface)] text-[var(--sunlit-ink-soft)] hover:bg-[var(--accent-soft)]"
              onClick={() => onNavigate(1)}
              type="button"
            >
              {locale === "ar" ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
            </button>
          </div>
        </div>

        <button
          className="sunlit-secondary mt-3 min-h-11 rounded-xl px-3 text-xs font-semibold"
          disabled={dateKey === todayKey}
          onClick={onGoToday}
          type="button"
        >
          {copy.today}
        </button>

        <div className="mt-5 grid max-h-[34rem] gap-2 overflow-y-auto pe-1 lg:min-h-0 lg:flex-1">
          {records.map((dayRecord) => {
            const dayMedia =
              dayRecord.mediaItems
                .flatMap((item) => (item.mediaAssetId ? [item.mediaAssetId] : []))
                .map((id) => mediaById.get(id))
                .find((asset): asset is MediaAssetRecord => asset !== undefined) ?? null;
            const selected = dayRecord.id === record.id;

            return (
              <button
                aria-current={selected ? "true" : undefined}
                className={`group flex min-w-0 items-center gap-3 rounded-2xl border p-2.5 text-start transition ${statusCardClass(dayRecord.status)} ${
                  selected
                    ? "ring-2 ring-[var(--focus)] ring-offset-1 ring-offset-[var(--surface)] shadow-sm"
                    : "hover:border-[var(--lavender)] hover:shadow-[var(--card-glow)]"
                }`}
                data-calendar-status={dayRecord.status}
                key={dayRecord.id}
                onClick={(event) => onChooseRecord(dayRecord, event.currentTarget)}
                type="button"
              >
                <span className="grid h-14 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-black/5 bg-[var(--sunlit-paper)] text-[var(--sunlit-muted)]">
                  {dayMedia && isVideoMedia(dayMedia) ? (
                    <VideoIcon aria-hidden="true" size={22} />
                  ) : dayMedia ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img alt="" className="h-full w-full object-cover" src={dayMedia.publicUrl} />
                  ) : (
                    <ImageIcon size={18} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sunlit-muted)]">
                    <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass(dayRecord.status)}`} />
                    {statusLabel(dayRecord.status, locale)}
                  </span>
                  <span className="mt-1 line-clamp-2 text-sm font-semibold leading-5 text-[var(--sunlit-ink)]">{contentTitle(dayRecord, locale)}</span>
                  <span className="mt-1 block text-[13px] font-bold text-[var(--sunlit-muted)]">{recordMomentLabel(dayRecord, copy, locale)}</span>
                </span>
                {selected ? (
                  <m.span
                    className="h-8 w-1 shrink-0 rounded-full bg-[var(--primary)]"
                    transition={shouldReduceMotion ? { duration: 0 } : calendarLayoutTransition}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </m.aside>

      <AnimatePresence mode="popLayout">
        <m.div
          animate="enter"
          className="min-w-0 pt-5 lg:h-full lg:overflow-y-auto lg:ps-6 lg:pe-2 lg:pt-0"
          data-calendar-motion-part="record-detail"
          exit="exit"
          initial={shouldReduceMotion ? false : "initial"}
          key={record.id}
          onAnimationComplete={onMotionComplete}
          transition={shouldReduceMotion ? { duration: 0 } : calendarLayoutTransition}
          variants={calendarRecordDetailVariants(locale === "ar")}
        >
          <div className="flex items-start justify-between gap-4 border-b border-[var(--sunlit-line)] pb-5">
            <div className="min-w-0">
              <button
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--sunlit-muted)] hover:text-[var(--link-hover)]"
                onClick={onBackToDay}
                type="button"
              >
                {locale === "ar" ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
                {copy.backToDay}
              </button>
              <p className="mt-3 text-xs font-medium text-[var(--sunlit-muted)]">
                {copy.calendarTitle} / {formatDayHeading(dateKey, locale)} / {formatCalendarTime(temporalContext, locale)}
              </p>
              <h2 className="mt-1 text-xl font-bold text-[var(--sunlit-ink)]" id="calendar-focus-title">
                {copy.details}
              </h2>
            </div>
            <button
              aria-label={copy.close}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--sunlit-line)] text-[var(--sunlit-muted)] transition hover:bg-[var(--accent-soft)]"
              onClick={onClose}
              type="button"
            >
              <X size={18} />
            </button>
          </div>

          <div className="mt-6">
            <CalendarDetails
              copy={copy}
              locale={locale}
              media={media}
              onCancelRequest={onCancelRequest}
              onSaveSchedule={onSaveSchedule}
              record={record}
              saving={saving}
              scheduleValue={scheduleValue}
              setScheduleValue={setScheduleValue}
            />
          </div>
        </m.div>
      </AnimatePresence>
    </div>
  );
}

function CalendarDetails({
  copy,
  locale,
  media,
  onCancelRequest,
  onSaveSchedule,
  record,
  saving,
  scheduleValue,
  setScheduleValue
}: {
  copy: CalendarCopy;
  locale: Locale;
  media: MediaAssetRecord | null;
  onCancelRequest: (origin: HTMLButtonElement) => void;
  onSaveSchedule: () => void;
  record: ContentRecord;
  saving: boolean;
  scheduleValue: string;
  setScheduleValue: (value: string) => void;
}) {
  const canChooseTime = ["APPROVED", "FAILED", "SCHEDULED"].includes(record.status);
  const caption = record.caption;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,.9fr)_minmax(17rem,1.1fr)] lg:items-start">
      <div>
        {media ? (
          <div className="mx-auto aspect-[4/5] max-h-[42rem] overflow-hidden rounded-2xl border border-[var(--sunlit-line)] bg-[var(--sunlit-paper)]">
            {isVideoMedia(media) ? (
              <video aria-label={media.filename} className="h-full w-full object-contain" controls playsInline preload="metadata" src={media.publicUrl} />
            ) : (
              // Workspace media intentionally bypasses Next image optimization.
              // eslint-disable-next-line @next/next/no-img-element
              <img alt={media.filename} className="h-full w-full object-contain" src={media.publicUrl} />
            )}
          </div>
        ) : (
          <div className="grid aspect-[4/5] max-h-[42rem] place-items-center rounded-2xl border border-dashed border-[var(--sunlit-line-strong)] bg-[var(--sunlit-paper)] text-[var(--sunlit-muted)]">
            <div className="text-center">
              <ImageIcon className="mx-auto" size={32} />
              <p className="mt-2 text-sm font-semibold">{locale === "ar" ? "لا توجد وسائط مرفقة" : "No media attached"}</p>
            </div>
          </div>
        )}
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ContentStatusBadge locale={locale} status={record.status} />
          <span className="text-xs font-medium text-[var(--sunlit-muted)]">{recordMomentLabel(record, copy, locale)}</span>
        </div>
        <h3 className="mt-4 text-xl font-bold leading-7 text-[var(--sunlit-ink)]">{contentTitle(record, locale)}</h3>
        {caption ? (
          <p className="mt-3 whitespace-pre-line text-base leading-7 text-[var(--sunlit-ink-soft)]" dir="auto">
            {caption}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium text-[var(--sunlit-muted)]">
          <span className="rounded-full bg-[var(--sunlit-paper)] px-3 py-1.5">{contentTypeLabel(record, locale)}</span>
          {record.contentPillar ? <span className="rounded-full bg-[var(--sunlit-paper)] px-3 py-1.5">{record.contentPillar}</span> : null}
          {record.campaignId ? <span className="rounded-full bg-[var(--sunlit-aqua-soft)] px-3 py-1.5">{campaignOriginLabel(record, locale)}</span> : null}
          <span className="rounded-full bg-[var(--sunlit-paper)] px-3 py-1.5">
            {record.mediaItems.flatMap((item) => (item.mediaAssetId ? [item.mediaAssetId] : [])).length} {locale === "ar" ? "وسائط" : "media"}
          </span>
        </div>

        {record.failureReason ? (
          <div className="mt-5 rounded-2xl bg-[var(--danger-soft)] p-4 text-sm font-semibold leading-6 text-[var(--danger)]">
            <AlertCircle className="me-2 inline" size={17} /> {record.failureReason}
          </div>
        ) : null}

        {canChooseTime ? (
          <div className="mt-6 border-t border-[var(--sunlit-line)] pt-5">
            <h4 className="text-sm font-semibold text-[var(--sunlit-ink)]">{record.status === "APPROVED" ? copy.schedulePost : copy.reschedule}</h4>
            <p className="mt-1 text-xs leading-5 text-[var(--sunlit-muted)]">{copy.allTimes}</p>
            <div className="mt-3">
              <PublishTimeFields
                id={`calendar-time-${record.id}`}
                locale={locale}
                min={minimumScheduleInput()}
                onChange={setScheduleValue}
                value={scheduleValue}
              />
            </div>
            <button
              className="sunlit-primary mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
              disabled={saving || !scheduleValue}
              onClick={onSaveSchedule}
              type="button"
            >
              <Send size={16} /> {saving ? (locale === "ar" ? "جارٍ الحفظ..." : "Saving...") : record.status === "APPROVED" ? copy.schedule : copy.saveNewTime}
            </button>
          </div>
        ) : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <Link
            className="sunlit-secondary inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
            href={`/${locale}/app/content-studio?item=${record.id}`}
          >
            <Pencil size={16} /> {copy.openEditor}
          </Link>
          {record.status === "PUBLISHED" ? (
            <Link
              className="sunlit-secondary inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
              href={`/${locale}/app/analytics`}
            >
              <MarkosAiIcon size={16} /> {copy.viewInsights}
            </Link>
          ) : null}
          {record.status === "SCHEDULED" ? (
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--danger)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--danger)] sm:col-span-2 lg:col-span-1"
              onClick={(event) => onCancelRequest(event.currentTarget)}
              type="button"
            >
              <X size={16} /> {copy.cancelSchedule}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function CalendarDayView({
  copy,
  dateKey,
  locale,
  mediaById,
  onChooseRecord,
  onClose,
  onGoToday,
  onNavigate,
  records,
  shouldReduceMotion,
  todayKey
}: {
  copy: CalendarCopy;
  dateKey: string;
  locale: Locale;
  mediaById: Map<string, MediaAssetRecord>;
  onChooseRecord: (record: ContentRecord, origin?: HTMLElement | null) => void;
  onClose: () => void;
  onGoToday: () => void;
  onNavigate: (direction: -1 | 1) => void;
  records: ContentRecord[];
  shouldReduceMotion: boolean;
  todayKey: string;
}) {
  const isPresent = useIsPresent();

  return (
    <m.div
      aria-hidden={isPresent ? undefined : true}
      className={isPresent ? undefined : "pointer-events-none"}
      data-calendar-motion-part="day-view"
      inert={isPresent ? undefined : true}
      transition={shouldReduceMotion ? { duration: 0 } : calendarLayoutTransition}
    >
      <div className="flex items-start justify-between gap-3 border-b border-[var(--sunlit-line)] pb-5">
        <button className="sunlit-secondary inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold" onClick={onClose} type="button">
          {locale === "ar" ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          <span className="hidden sm:inline">{copy.backToCalendar}</span>
        </button>
        <div className="min-w-0 flex-1 text-center">
          <h2 className="text-xl font-bold leading-7 text-[var(--sunlit-ink)] sm:text-2xl" id="calendar-focus-title">
            {formatDayHeading(dateKey, locale)}
          </h2>
          <p className="mt-1 text-sm font-semibold text-[var(--sunlit-muted)]">{formatItemCount(records.length, locale)}</p>
        </div>
        <button
          aria-label={copy.close}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--sunlit-line)] text-[var(--sunlit-muted)] transition hover:bg-[var(--accent-soft)]"
          onClick={onClose}
          type="button"
        >
          <X size={18} />
        </button>
      </div>

      <div className="mt-4 flex items-center justify-center gap-2">
        <button
          aria-label={copy.previousDay}
          className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--sunlit-line)] bg-[var(--surface)] text-[var(--sunlit-ink-soft)] transition hover:bg-[var(--accent-soft)]"
          onClick={() => onNavigate(-1)}
          type="button"
        >
          {locale === "ar" ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
        <button className="sunlit-secondary min-h-11 rounded-xl px-4 text-sm font-semibold" disabled={dateKey === todayKey} onClick={onGoToday} type="button">
          {copy.today}
        </button>
        <button
          aria-label={copy.nextDay}
          className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--sunlit-line)] bg-[var(--surface)] text-[var(--sunlit-ink-soft)] transition hover:bg-[var(--accent-soft)]"
          onClick={() => onNavigate(1)}
          type="button"
        >
          {locale === "ar" ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
        </button>
      </div>

      {records.length > 0 ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {records.map((record) => (
            <CalendarDayRecordButton
              key={record.id}
              locale={locale}
              media={
                record.mediaItems
                  .flatMap((item) => (item.mediaAssetId ? [item.mediaAssetId] : []))
                  .map((id) => mediaById.get(id))
                  .find((asset): asset is MediaAssetRecord => asset !== undefined) ?? null
              }
              onClick={(origin) => onChooseRecord(record, origin)}
              record={record}
              copy={copy}
            />
          ))}
        </div>
      ) : (
        <div className="mt-6 grid min-h-64 place-items-center rounded-2xl border border-dashed border-[var(--sunlit-line-strong)] bg-[var(--sunlit-paper)] p-6 text-center">
          <div className="max-w-sm">
            <CalendarDays className="mx-auto text-[var(--link)]" size={36} />
            <p className="mt-3 text-sm font-semibold leading-6 text-[var(--sunlit-muted)]">{copy.emptyDay}</p>
            <Link
              className="sunlit-primary mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
              href={`/${locale}/app/content-studio`}
            >
              <Plus size={17} /> {copy.addContent}
            </Link>
          </div>
        </div>
      )}
    </m.div>
  );
}

function UnscheduledDrawer({
  copy,
  error,
  hasMore,
  loadingMore,
  locale,
  onClose,
  onLoadMore,
  records,
  restoreFocusRef,
  shouldReduceMotion,
  total
}: {
  copy: CalendarCopy;
  error: string | null;
  hasMore: boolean;
  loadingMore: boolean;
  locale: Locale;
  onClose: () => void;
  onLoadMore: () => void;
  records: ContentRecord[];
  restoreFocusRef?: RefObject<HTMLElement | null> | undefined;
  shouldReduceMotion: boolean;
  total: number;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { dialogRef, onCancel, onKeyDown } = useModalDialog({ onClose, initialFocusRef: headingRef, restoreFocusRef });

  return (
    <m.dialog
      animate={{ opacity: 1 }}
      aria-labelledby="calendar-unscheduled-title"
      className="sunlit-modal-shell z-[70] bg-[var(--overlay)] backdrop-blur-[2px]"
      exit={{ opacity: 0 }}
      initial={shouldReduceMotion ? false : { opacity: 0 }}
      onCancel={onCancel}
      onKeyDown={onKeyDown}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      ref={dialogRef}
      transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.14 }}
    >
      <m.aside
        animate={{ opacity: 1, x: 0 }}
        className="sunlit-panel absolute inset-y-0 end-0 flex w-[min(31rem,calc(100vw-1rem))] flex-col rounded-none border-y-0 border-e-0 shadow-[var(--shadow-md)] sm:w-[min(31rem,calc(100vw-2rem))] sm:rounded-s-[2rem]"
        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: locale === "ar" ? -24 : 24 }}
        id="calendar-unscheduled-drawer"
        initial={shouldReduceMotion ? false : { opacity: 0, x: locale === "ar" ? -24 : 24 }}
        transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      >
        <header className="flex items-start justify-between gap-4 border-b border-[var(--sunlit-line)] px-5 py-5 sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--sunlit-pink-soft)] text-[var(--sunlit-pink)]">
              <CalendarDays size={20} />
            </span>
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-[var(--sunlit-ink)] outline-none" id="calendar-unscheduled-title" ref={headingRef} tabIndex={-1}>
                {copy.unscheduled} <span className="text-[var(--sunlit-muted)]">· {formatCompactCount(total, locale)}</span>
              </h2>
              <p className="mt-1 text-sm font-semibold leading-5 text-[var(--sunlit-muted)]">{copy.unscheduledDescription}</p>
            </div>
          </div>
          <button
            aria-label={copy.close}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--sunlit-line)] bg-[var(--surface)] text-[var(--sunlit-muted)] transition hover:bg-[var(--accent-soft)]"
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </header>

        <div className="sunlit-card-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5" tabIndex={0}>
          {records.length > 0 ? (
            <div className="grid gap-2.5">
              {records.map((record) => (
                <Link
                  className="rounded-2xl border border-[var(--sunlit-line)] bg-[var(--surface)] px-4 py-3.5 transition hover:border-[var(--lavender)] hover:shadow-[var(--card-glow)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                  href={`/${locale}/app/content-studio?item=${record.id}&source=calendar`}
                  key={record.id}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 break-words text-base font-semibold leading-6 text-[var(--sunlit-ink)]">
                        {contentTitle(record, locale)}
                      </span>
                      <span className="mt-1 block text-xs font-medium leading-5 text-[var(--sunlit-muted)]">
                        {contentTypeLabel(record, locale)} · {copy.updated} {formatCalendarDateTime(record.updatedAt, locale)}
                      </span>
                      {record.campaignId ? (
                        <span className="mt-1 block text-xs font-semibold text-[var(--sunlit-aqua-dark)]">{campaignOriginLabel(record, locale)}</span>
                      ) : null}
                    </span>
                    <ContentStatusBadge className="shrink-0" locale={locale} status={record.status} />
                  </span>
                </Link>
              ))}
              {error ? (
                <p
                  className="rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,var(--border))] bg-[var(--danger-soft)] p-4 text-sm leading-6 text-[var(--danger)]"
                  role="alert"
                >
                  {error}
                </p>
              ) : null}
              {hasMore ? (
                <button
                  className="sunlit-secondary mt-1 min-h-11 rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
                  disabled={loadingMore}
                  onClick={onLoadMore}
                  type="button"
                >
                  {loadingMore ? copy.loadingMore : error ? (locale === "ar" ? "إعادة المحاولة" : "Retry") : copy.loadMore}
                </button>
              ) : null}
            </div>
          ) : (
            <div className="grid min-h-56 place-items-center rounded-2xl border border-dashed border-[var(--sunlit-line-strong)] bg-[var(--sunlit-paper)] p-6 text-center">
              <p className="text-base font-bold leading-6 text-[var(--sunlit-muted)]">{copy.unscheduledEmpty}</p>
            </div>
          )}
        </div>
      </m.aside>
    </m.dialog>
  );
}

function CalendarDayColumn({
  dateKey,
  locale,
  onChooseDate,
  onChooseRecord,
  openDayLabel,
  records,
  selectedDateKey,
  shouldReduceMotion,
  todayKey
}: {
  dateKey: string;
  locale: Locale;
  onChooseDate: (origin: HTMLElement) => void;
  onChooseRecord: (record: ContentRecord, origin?: HTMLElement | null) => void;
  openDayLabel: string;
  records: ContentRecord[];
  selectedDateKey: string;
  shouldReduceMotion: boolean;
  todayKey: string;
}) {
  const isSelected = dateKey === selectedDateKey;
  const isToday = dateKey === todayKey;

  return (
    <m.section
      className={
        isSelected
          ? "min-w-0 cursor-pointer rounded-2xl border border-[color-mix(in_srgb,var(--secondary)_55%,transparent)] bg-[var(--surface)] p-3 text-start shadow-[0_10px_28px_color-mix(in_srgb,var(--secondary)_10%,transparent)] md:min-h-[min(34rem,calc(100dvh-19rem))]"
          : "min-w-0 cursor-pointer rounded-2xl border border-[var(--sunlit-line)] bg-[var(--surface)] p-3 text-start md:min-h-[min(34rem,calc(100dvh-19rem))]"
      }
      data-calendar-day-surface={dateKey}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("button, a, input, select, textarea, [role='button']")) return;
        onChooseDate(event.currentTarget);
      }}
      transition={shouldReduceMotion ? { duration: 0 } : calendarLayoutTransition}
    >
      <button
        aria-label={`${openDayLabel}: ${formatDayHeading(dateKey, locale)} · ${formatItemCount(records.length, locale)}`}
        className="flex w-full items-center justify-between gap-2 rounded-xl text-start outline-none transition hover:bg-[var(--accent-soft)] focus-visible:ring-2 focus-visible:ring-[var(--focus)] md:block"
        onClick={(event) => onChooseDate(event.currentTarget)}
        type="button"
      >
        <span className="block text-[13px] font-semibold uppercase tracking-[.1em] text-[var(--sunlit-muted)] rtl:tracking-normal">
          {formatWeekday(dateKey, locale)}
        </span>
        <span
          className={
            isToday
              ? "mt-1 inline-grid h-8 w-8 place-items-center rounded-full bg-[var(--sunlit-coral)] text-sm font-semibold text-[var(--on-primary)]"
              : "mt-1 block text-lg font-bold text-[var(--sunlit-ink)]"
          }
        >
          {Number(dateKey.slice(-2))}
        </span>
      </button>
      <div className="mt-2 grid gap-1.5">
        {records.length > 0 ? (
          <>
            {records.slice(0, 3).map((record) => (
              <m.button
                aria-label={`${statusLabel(record.status, locale)}: ${contentTitle(record, locale)} · ${contentTypeLabel(record, locale)} · ${calendarPlacementLabel(record, locale)}`}
                className="min-w-0 rounded-xl border border-[var(--sunlit-line)] bg-[var(--surface)] px-2.5 py-1.5 text-start outline-none transition hover:-translate-y-0.5 hover:border-[var(--lavender)] hover:shadow-[var(--card-glow)] focus-visible:ring-2 focus-visible:ring-[var(--focus)] motion-reduce:transition-none"
                key={record.id}
                onClick={(event) => onChooseRecord(record, event.currentTarget)}
                transition={shouldReduceMotion ? { duration: 0 } : calendarLayoutTransition}
                type="button"
              >
                <ContentStatusBadge className="max-w-full px-1.5 py-0" locale={locale} status={record.status} />
                <span className="mt-1 line-clamp-2 break-words text-[13px] font-semibold leading-5 text-[var(--sunlit-ink)]" dir="auto">
                  {contentTitle(record, locale)}
                </span>
                <span className="mt-0.5 block truncate text-[13px] font-medium text-[var(--sunlit-muted)]">
                  {contentTypeLabel(record, locale)} · {calendarPlacementLabel(record, locale)}
                </span>
              </m.button>
            ))}
            {records.length > 3 ? (
              <button
                className="rounded-lg py-1 text-center text-[13px] font-semibold text-[var(--sunlit-muted)] hover:text-[var(--link-hover)]"
                onClick={(event) => onChooseDate(event.currentTarget)}
                type="button"
              >
                +{formatCompactCount(records.length - 3, locale)}
              </button>
            ) : null}
          </>
        ) : (
          <button
            aria-label={`${openDayLabel}: ${formatDayHeading(dateKey, locale)}`}
            className="rounded-xl border border-dashed border-[var(--sunlit-line)] bg-[var(--surface)] px-2 py-3 text-center text-[13px] font-bold text-[var(--sunlit-muted)] hover:border-[var(--lavender)]"
            onClick={(event) => onChooseDate(event.currentTarget)}
            type="button"
          >
            —
          </button>
        )}
      </div>
    </m.section>
  );
}

function MonthOverview({
  anchorMonthKey,
  dateKeys,
  locale,
  onChooseDate,
  recordsByDate,
  selectedDateKey,
  shouldReduceMotion,
  todayKey
}: {
  anchorMonthKey: string;
  dateKeys: string[];
  locale: Locale;
  onChooseDate: (dateKey: string, origin?: HTMLElement | null) => void;
  recordsByDate: Map<string, ContentRecord[]>;
  selectedDateKey: string;
  shouldReduceMotion: boolean;
  todayKey: string;
}) {
  const weekdayKeys = Array.from({ length: 7 }, (_, index) => addDays("2026-08-16", index));

  return (
    <div className="mt-4">
      <div aria-label={locale === "ar" ? "تقويم الشهر" : "Month calendar"} className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {weekdayKeys.map((dateKey) => (
          <div
            className={`pb-1 text-center font-semibold text-[var(--sunlit-muted)] ${
              locale === "ar" ? "text-base tracking-normal" : "text-sm uppercase tracking-[.08em]"
            }`}
            key={dateKey}
          >
            {formatWeekday(dateKey, locale)}
          </div>
        ))}
        {dateKeys.map((dateKey) => {
          const dayNumber = Number(dateKey.slice(-2));
          const dayRecords = recordsByDate.get(dateKey) ?? [];
          const currentMonth = dateKey.slice(0, 7) === anchorMonthKey.slice(0, 7);
          const selected = dateKey === selectedDateKey;
          const today = dateKey === todayKey;
          const statusGroups = monthStatusGroups(dayRecords);
          const visibleStatusGroups = [...statusGroups]
            .sort((left, right) => monthStatusDisplayPriority(left.status) - monthStatusDisplayPriority(right.status))
            .slice(0, 2);
          const visibleStatuses = new Set(visibleStatusGroups.map((group) => group.status));
          const hiddenItemCount = statusGroups.filter((group) => !visibleStatuses.has(group.status)).reduce((total, group) => total + group.count, 0);
          const statusSummary = statusGroups.map((group) => `${statusLabel(group.status, locale)}: ${formatCompactCount(group.count, locale)}`).join(", ");
          const dayNumberSize = locale === "ar" ? "text-lg" : "text-base";

          return (
            <m.button
              aria-label={`${formatDayHeading(dateKey, locale)} · ${formatItemCount(dayRecords.length, locale)}${statusSummary ? ` · ${statusSummary}` : ""}`}
              className={
                selected
                  ? "h-16 overflow-hidden rounded-xl border border-[color-mix(in_srgb,var(--secondary)_55%,transparent)] bg-[var(--surface)] p-1.5 text-start shadow-[0_8px_20px_color-mix(in_srgb,var(--secondary)_9%,transparent)]"
                  : "h-16 overflow-hidden rounded-xl border border-[var(--sunlit-line)] bg-[var(--surface)] p-1.5 text-start hover:border-[var(--lavender)]"
              }
              key={dateKey}
              onClick={(event) => onChooseDate(dateKey, event.currentTarget)}
              transition={shouldReduceMotion ? { duration: 0 } : calendarLayoutTransition}
              type="button"
            >
              <span className="flex items-start justify-between gap-1">
                <span
                  className={
                    today
                      ? `grid h-7 w-7 place-items-center rounded-full bg-[var(--sunlit-coral)] font-bold leading-none text-[var(--on-primary)] ${dayNumberSize}`
                      : currentMonth
                        ? `font-bold leading-none text-[var(--sunlit-ink)] ${dayNumberSize}`
                        : `font-bold leading-none text-[var(--sunlit-muted)] opacity-45 ${dayNumberSize}`
                  }
                >
                  {formatCompactCount(dayNumber, locale)}
                </span>
                {dayRecords.length > 0 ? (
                  <span
                    aria-hidden="true"
                    className="inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[var(--sunlit-paper-deep)] px-1.5 text-[13px] font-bold text-[var(--sunlit-ink-soft)]"
                  >
                    {formatCompactCount(dayRecords.length, locale)}
                  </span>
                ) : null}
              </span>
              {visibleStatusGroups.length > 0 ? (
                <span aria-hidden="true" className="mt-1 flex flex-wrap gap-1">
                  {visibleStatusGroups.map((group) => (
                    <span
                      className={`inline-flex min-h-5 items-center gap-1 rounded-md px-1.5 text-[13px] font-bold ${monthStatusMarkerClass(group.status)}`}
                      key={group.status}
                      title={statusLabel(group.status, locale)}
                    >
                      <MonthStatusGlyph size={13} status={group.status} />
                      {formatCompactCount(group.count, locale)}
                    </span>
                  ))}
                  {hiddenItemCount > 0 ? (
                    <span className="inline-flex min-h-5 items-center rounded-md bg-[var(--sunlit-paper-deep)] px-1.5 text-[13px] font-bold text-[var(--sunlit-muted)]">
                      +{formatCompactCount(hiddenItemCount, locale)}
                    </span>
                  ) : null}
                </span>
              ) : null}
            </m.button>
          );
        })}
      </div>
    </div>
  );
}

function MonthStatusGlyph({ size, status }: { size: number; status: ContentStatus }) {
  if (status === "FAILED") return <AlertCircle aria-hidden="true" size={size} />;
  if (status === "SCHEDULED") return <CalendarDays aria-hidden="true" size={size} />;
  if (status === "PUBLISHED") return <CheckCircle2 aria-hidden="true" size={size} />;
  if (status === "APPROVED") return <CheckCircle2 aria-hidden="true" size={size} />;
  if (status === "DRAFT") return <Pencil aria-hidden="true" size={size} />;
  return <List aria-hidden="true" size={size} />;
}

function CalendarDayRecordButton({
  copy,
  locale,
  media,
  onClick,
  record
}: {
  copy: CalendarCopy;
  locale: Locale;
  media: MediaAssetRecord | null;
  onClick: (origin: HTMLButtonElement) => void;
  record: ContentRecord;
}) {
  return (
    <button
      className={`group min-w-0 rounded-2xl border p-3 text-start transition hover:-translate-y-0.5 hover:shadow-[var(--card-glow)] motion-reduce:transition-none ${statusCardClass(record.status)}`}
      onClick={(event) => onClick(event.currentTarget)}
      type="button"
    >
      <span className="flex gap-3">
        <span className="grid h-20 w-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-black/5 bg-[var(--surface)] text-[var(--sunlit-muted)]">
          {media && isVideoMedia(media) ? (
            <VideoIcon aria-hidden="true" size={26} />
          ) : media ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="" className="h-full w-full object-cover" src={media.publicUrl} />
            </>
          ) : (
            <ImageIcon size={22} />
          )}
        </span>
        <span className="min-w-0 flex-1 py-0.5">
          <ContentStatusBadge locale={locale} status={record.status} />
          <span className="mt-2 min-w-0 line-clamp-2 text-base font-semibold leading-6 text-[var(--sunlit-ink)]">{contentTitle(record, locale)}</span>
          <span className="mt-1.5 block text-xs font-medium text-[var(--sunlit-muted)]">{recordMomentLabel(record, copy, locale)}</span>
        </span>
        <span className="self-center text-[var(--sunlit-muted)] transition group-hover:text-[var(--link-hover)] motion-reduce:transition-none">
          {locale === "ar" ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
        </span>
      </span>
    </button>
  );
}

function calendarFilterOptions(copy: CalendarCopy, locale: Locale): Array<{ label: string; value: CalendarFilter }> {
  return [
    { label: copy.all, value: null },
    { label: copy.draft, value: "draft" },
    { label: contentStatusLabel("APPROVED", locale), value: "ready" },
    { label: contentStatusLabel("SCHEDULED", locale), value: "scheduled" },
    { label: copy.published, value: "published" },
    { label: copy.failed, value: "failed" }
  ];
}

function calendarFilterStatus(filter: CalendarFilter): ContentStatus | null {
  if (filter === "draft") return "DRAFT";
  if (filter === "ready") return "APPROVED";
  if (filter === "scheduled") return "SCHEDULED";
  if (filter === "published") return "PUBLISHED";
  if (filter === "failed") return "FAILED";
  return null;
}

function calendarCopy(locale: Locale): CalendarCopy {
  if (locale === "ar") {
    return {
      addContent: "إنشاء محتوى",
      all: "الكل",
      allContentTypes: "كل الأنواع",
      allTimes: "جميع المواعيد بتوقيت البحرين.",
      backToCalendar: "العودة إلى التقويم",
      backToDay: "العودة إلى اليوم",
      cancel: "رجوع",
      cancelConfirm: "هل تريد إلغاء موعد هذا المحتوى؟",
      cancelSchedule: "إلغاء الموعد",
      calendarTitle: "تقويم المحتوى",
      close: "إغلاق",
      contentType: "نوع المحتوى",
      details: "تفاصيل المحتوى",
      draft: "مسودة",
      emptyDay: "لا يوجد محتوى مخطط أو مجدول أو منشور في هذا اليوم.",
      failed: "تعذّر النشر",
      loading: "جارٍ تحميل تقويم مساحة العمل...",
      loadMore: "تحميل المزيد",
      loadingMore: "جارٍ التحميل...",
      month: "الشهر",
      nextDay: "اليوم التالي",
      openDay: "فتح اليوم",
      openEditor: "تعديل المحتوى",
      planned: "مخطط",
      previousDay: "اليوم السابق",
      published: "منشور",
      ready: "جاهز للجدولة",
      refresh: "تحديث",
      reschedule: "اختيار موعد جديد",
      saveNewTime: "حفظ الموعد الجديد",
      schedule: "جدولة المحتوى",
      schedulePost: "اختيار موعد النشر",
      scheduled: "مجدول في MARKOS",
      scheduledThisWeek: "مجدول هذا الأسبوع",
      today: "اليوم",
      unscheduled: "غير المجدول",
      unscheduledDescription: "المحتوى في حالات المسودة وقيد المراجعة والجاهز، دون تاريخ مخطط.",
      unscheduledEmpty: "لا يوجد محتوى غير مجدول ضمن عامل التصفية الحالي.",
      updated: "آخر تحديث",
      viewInsights: "عرض الإحصاءات",
      week: "الأسبوع"
    };
  }

  return {
    addContent: "Create content",
    all: "All",
    allContentTypes: "All types",
    allTimes: "All times are shown in Bahrain time.",
    backToCalendar: "Back to calendar",
    backToDay: "Back to day",
    cancel: "Go back",
    cancelConfirm: "Cancel this content schedule?",
    cancelSchedule: "Cancel schedule",
    calendarTitle: "Content calendar",
    close: "Close",
    contentType: "Content type",
    details: "Content details",
    draft: "Draft",
    emptyDay: "No content is planned, scheduled, or published on this day.",
    failed: "Failed",
    loading: "Loading the workspace calendar...",
    loadMore: "Load more",
    loadingMore: "Loading...",
    month: "Month",
    nextDay: "Next day",
    openDay: "Open day",
    openEditor: "Edit content",
    planned: "Planned",
    previousDay: "Previous day",
    published: "Published",
    ready: "Ready to schedule",
    refresh: "Refresh",
    reschedule: "Choose a new time",
    saveNewTime: "Save new time",
    schedule: "Schedule content",
    schedulePost: "Choose publishing time",
    scheduled: "Scheduled in MARKOS",
    scheduledThisWeek: "Scheduled this week",
    today: "Today",
    unscheduled: "Unscheduled",
    unscheduledDescription: "Draft, In review, and Ready posts without a planned date.",
    unscheduledEmpty: "There is no unscheduled content in the current filter.",
    updated: "Updated",
    viewInsights: "View insights",
    week: "Week"
  };
}

function groupCalendarRecords(records: ContentRecord[]): Map<string, ContentRecord[]> {
  const grouped = new Map<string, ContentRecord[]>();

  for (const record of records) {
    const dateKey = calendarDateKey(record);
    if (!dateKey) continue;
    const existing = grouped.get(dateKey) ?? [];
    existing.push(record);
    grouped.set(dateKey, existing);
  }

  for (const [dateKey, items] of grouped) {
    grouped.set(
      dateKey,
      items.sort((left, right) => {
        const leftInstant = calendarPlacementInstant(left);
        const rightInstant = calendarPlacementInstant(right);
        if (!leftInstant || !rightInstant) return 0;
        return Date.parse(leftInstant) - Date.parse(rightInstant);
      })
    );
  }

  return grouped;
}

function matchesCalendarFilter(record: ContentRecord, filter: CalendarFilter): boolean {
  if (filter === "draft") return record.status === "DRAFT";
  if (filter === "scheduled") return record.status === "SCHEDULED";
  if (filter === "ready") return record.status === "APPROVED";
  if (filter === "published") return record.status === "PUBLISHED";
  if (filter === "failed") return record.status === "FAILED";
  return true;
}

function calendarFilterStatuses(filter: Exclude<CalendarFilter, null>): ContentStatus[] {
  if (filter === "draft") return ["DRAFT"];
  if (filter === "ready") return ["APPROVED"];
  if (filter === "scheduled") return ["SCHEDULED"];
  if (filter === "published") return ["PUBLISHED"];
  return ["FAILED"];
}

function mergeRecords(current: ContentRecord[], incoming: ContentRecord[]): ContentRecord[] {
  const records = new Map(current.map((record) => [record.id, record]));
  for (const record of incoming) records.set(record.id, record);
  return Array.from(records.values());
}

function mergeMediaAssets(current: MediaAssetRecord[], incoming: MediaAssetRecord[]): MediaAssetRecord[] {
  const assets = new Map(current.map((asset) => [asset.id, asset]));
  for (const asset of incoming) assets.set(asset.id, asset);
  return Array.from(assets.values());
}

function calendarPlacementInstant(record: ContentRecord): string | null {
  if (record.status === "PUBLISHED" && record.publishedAt) return record.publishedAt;
  if ((record.status === "SCHEDULED" || record.status === "FAILED") && record.scheduledAt) return record.scheduledAt;
  if ((record.status === "DRAFT" || record.status === "IN_REVIEW" || record.status === "APPROVED") && record.plannedAt) return record.plannedAt;
  return null;
}

function calendarDateKey(record: ContentRecord): string | null {
  const instant = calendarPlacementInstant(record);
  return instant ? bahrainDateKey(instant) : null;
}

function isScheduledInWeek(record: ContentRecord, dateKey: string): boolean {
  if (record.status !== "SCHEDULED" || !record.scheduledAt) return false;
  const weekStart = startOfWeek(dateKey);
  const recordDate = bahrainDateKey(record.scheduledAt);
  return recordDate >= weekStart && recordDate <= addDays(weekStart, 6);
}

function contentTitle(record: ContentRecord, locale: Locale): string {
  const caption = record.caption;
  const title = (record.brief ?? caption ?? record.contentPillar ?? "").split(/[.!?؟\n]/)[0]?.trim();
  if (!title) return contentTypeLabel(record, locale);
  return title;
}

function isVideoMedia(media: MediaAssetRecord): boolean {
  return media.type === "VIDEO" || media.mimeType.startsWith("video/");
}

function campaignOriginLabel(record: ContentRecord, locale: Locale): string {
  if (record.campaignWeek === undefined) return locale === "ar" ? "حملة" : "Campaign";
  return locale === "ar" ? `حملة · الأسبوع ${record.campaignWeek}` : `Campaign · Week ${record.campaignWeek}`;
}

function contentTypeLabel(record: ContentRecord, locale: Locale): string {
  return contentTypeName(record.contentType, locale);
}

function contentTypeName(contentType: ContentType, locale: Locale): string {
  const labels =
    locale === "ar"
      ? { CAROUSEL: "منشور متعدد", POST: "منشور", REEL: "ريل", STORY: "قصة" }
      : { CAROUSEL: "Carousel", POST: "Post", REEL: "Reel", STORY: "Story" };
  return labels[contentType];
}

function statusLabel(status: ContentStatus, locale: Locale): string {
  return contentStatusLabel(status, locale);
}

function statusBadgeClass(status: ContentStatus): string {
  return contentStatusBadgeClass(status);
}

function statusDotClass(status: ContentStatus): string {
  return contentStatusDotClass(status);
}

function monthStatusGroups(records: ContentRecord[]): Array<{ count: number; status: ContentStatus }> {
  const order: ContentStatus[] = ["DRAFT", "APPROVED", "SCHEDULED", "PUBLISHED", "FAILED", "IN_REVIEW"];
  const counts = new Map<ContentStatus, number>();
  for (const record of records) counts.set(record.status, (counts.get(record.status) ?? 0) + 1);
  return order.flatMap((status) => {
    const count = counts.get(status);
    return count ? [{ count, status }] : [];
  });
}

function monthStatusDisplayPriority(status: ContentStatus): number {
  const priorities: Record<ContentStatus, number> = {
    FAILED: 0,
    SCHEDULED: 1,
    APPROVED: 2,
    IN_REVIEW: 3,
    DRAFT: 4,
    PUBLISHED: 5
  };
  return priorities[status];
}

function monthStatusMarkerClass(status: ContentStatus): string {
  return contentStatusBadgeClass(status);
}

function statusCardClass(status: ContentStatus): string {
  if (status === "DRAFT") return "calendar-status-card--draft";
  if (status === "APPROVED") return "calendar-status-card--ready";
  if (status === "SCHEDULED") return "calendar-status-card--scheduled";
  if (status === "PUBLISHED") return "calendar-status-card--published";
  if (status === "FAILED") return "calendar-status-card--failed";
  return "calendar-status-card--review";
}

function recordMomentLabel(record: ContentRecord, copy: CalendarCopy, locale: Locale): string {
  if (record.status === "PUBLISHED" && record.publishedAt) return `${copy.published} · ${formatCalendarTime(record.publishedAt, locale)}`;
  if (record.scheduledAt)
    return `${record.status === "SCHEDULED" ? copy.scheduled : statusLabel(record.status, locale)} · ${formatCalendarTime(record.scheduledAt, locale)}`;
  if (record.plannedAt) return `${copy.planned} · ${formatCalendarTime(record.plannedAt, locale)}`;
  return copy.unscheduled;
}

function calendarPlacementLabel(record: ContentRecord, locale: Locale): string {
  if (record.status === "PUBLISHED" && record.publishedAt) return formatCalendarTime(record.publishedAt, locale);
  if (record.scheduledAt) return formatCalendarTime(record.scheduledAt, locale);
  if (record.plannedAt) return locale === "ar" ? "مخطط" : "Planned";
  return locale === "ar" ? "غير مجدول" : "Unscheduled";
}

function formatItemCount(count: number, locale: Locale): string {
  if (locale === "ar") return count === 1 ? "عنصر واحد" : `${formatCompactCount(count, locale)} عناصر`;
  return `${count} ${count === 1 ? "item" : "items"}`;
}

function formatCompactCount(count: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-BH" : "en-BH", { maximumFractionDigits: 0 }).format(count);
}

function bahrainDateKey(value: Date | string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    timeZone: BAHRAIN_TIME_ZONE,
    year: "numeric"
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function formatCalendarTime(value: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-BH" : "en-BH", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: BAHRAIN_TIME_ZONE
  }).format(new Date(value));
}

function formatCalendarDateTime(value: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-BH" : "en-BH", {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    timeZone: BAHRAIN_TIME_ZONE
  }).format(new Date(value));
}

function plainDate(dateKey: string): Date {
  return new Date(`${dateKey}T12:00:00.000Z`);
}

function addDays(dateKey: string, amount: number): string {
  const date = plainDate(dateKey);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function addMonths(dateKey: string, amount: number): string {
  const date = plainDate(`${dateKey.slice(0, 7)}-01`);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return date.toISOString().slice(0, 10);
}

function startOfWeek(dateKey: string): string {
  return addDays(dateKey, -plainDate(dateKey).getUTCDay());
}

function calendarMonthGrid(monthStartKey: string): string[] {
  const gridStart = startOfWeek(monthStartKey);
  return Array.from({ length: 42 }, (_, index) => addDays(gridStart, index));
}

function formatWeekday(dateKey: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-BH" : "en-BH", { timeZone: "UTC", weekday: "short" }).format(plainDate(dateKey));
}

function formatDayHeading(dateKey: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-BH" : "en-BH", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    weekday: "long",
    year: "numeric"
  }).format(plainDate(dateKey));
}

function formatCompactDate(dateKey: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-BH" : "en-BH", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    year: "numeric"
  }).format(plainDate(dateKey));
}

function formatMonthLabel(monthStartKey: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-BH" : "en-BH", { month: "long", timeZone: "UTC", year: "numeric" }).format(plainDate(monthStartKey));
}

function formatWeekRange(dateKeys: string[], locale: Locale): string {
  const first = dateKeys[0];
  const last = dateKeys.at(-1);
  if (!first || !last) return "";
  const formatter = new Intl.DateTimeFormat(locale === "ar" ? "ar-BH" : "en-BH", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${formatter.format(plainDate(first))} – ${formatter.format(plainDate(last))}`;
}

function defaultScheduleInput(scheduledAt?: string): string {
  if (scheduledAt) return bahrainInputValue(scheduledAt);
  return `${addDays(bahrainDateKey(new Date()), 1)}T18:00`;
}

function minimumScheduleInput(): string {
  const now = new Date(Date.now() + 5 * 60 * 1000);
  return bahrainInputValue(now.toISOString());
}

function bahrainInputValue(value: string): string {
  const dateKey = bahrainDateKey(value);
  const parts = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    timeZone: BAHRAIN_TIME_ZONE
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "00";
  return `${dateKey}T${part("hour")}:${part("minute")}`;
}

function bahrainInputToIso(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error("Choose a valid future date and time.");
  const date = new Date(`${value}:00${BAHRAIN_UTC_OFFSET}`);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) throw new Error("Choose a future date and time.");
  return date.toISOString();
}

function handleFocusDialogKeyDown(event: KeyboardEvent<HTMLElement>, layer: CalendarLayer, backToDay: () => void, closeDrillDown: () => void): void {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    if (layer === "record") backToDay();
    else closeDrillDown();
    return;
  }

  trapDialogTab(event);
}

function handleConfirmationKeyDown(event: KeyboardEvent<HTMLElement>, close: () => void): void {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    close();
    return;
  }

  trapDialogTab(event);
}

function trapDialogTab(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== "Tab") return;
  const focusable = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((element) => element.getClientRects().length > 0 && element.getAttribute("aria-hidden") !== "true");
  const first = focusable[0];
  const last = focusable.at(-1);
  if (!first || !last) return;

  if (!focusable.includes(document.activeElement as HTMLElement)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
    return;
  }

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

const CALENDAR_HISTORY_DEPTH_KEY = "markosCalendarDepth";

function readCalendarUrlState(search: string, todayKey: string): CalendarUrlState {
  const parameters = new URLSearchParams(search);
  const view: CalendarView = parameters.get("view") === "month" ? "month" : "week";
  const filterValue = parameters.get("filter");
  const activeFilter: CalendarFilter =
    filterValue === "draft" || filterValue === "ready" || filterValue === "scheduled" || filterValue === "published" || filterValue === "failed"
      ? filterValue
      : null;
  const contentTypeValue = parameters.get("type");
  const contentTypeFilter: ContentType | null =
    contentTypeValue === "POST" || contentTypeValue === "CAROUSEL" || contentTypeValue === "STORY" || contentTypeValue === "REEL" ? contentTypeValue : null;
  const dayValue = parameters.get("day");
  const selectedDay = dayValue && isCalendarDateKey(dayValue) ? dayValue : null;
  const anchorValue = parameters.get("anchor");
  const anchorDateKey = anchorValue && isCalendarDateKey(anchorValue) ? anchorValue : (selectedDay ?? todayKey);
  const itemValue = parameters.get("item")?.trim() || null;
  const layer: CalendarLayer = selectedDay ? (itemValue ? "record" : "day") : "overview";

  return {
    activeFilter,
    anchorDateKey,
    contentTypeFilter,
    layer,
    selectedDateKey: selectedDay ?? anchorDateKey,
    selectedRecordId: layer === "record" ? itemValue : null,
    view
  };
}

function writeCalendarUrl(state: CalendarUrlState, method: "push" | "replace", depth: number): void {
  const url = new URL(window.location.href);
  url.searchParams.set("view", state.view);
  url.searchParams.set("anchor", state.anchorDateKey);

  if (state.activeFilter) url.searchParams.set("filter", state.activeFilter);
  else url.searchParams.delete("filter");

  if (state.contentTypeFilter !== undefined) {
    if (state.contentTypeFilter) url.searchParams.set("type", state.contentTypeFilter);
    else url.searchParams.delete("type");
  }

  if (state.layer === "day" || state.layer === "record") url.searchParams.set("day", state.selectedDateKey);
  else url.searchParams.delete("day");

  if (state.layer === "record" && state.selectedRecordId) url.searchParams.set("item", state.selectedRecordId);
  else url.searchParams.delete("item");

  const currentHistoryState = window.history.state;
  const preservedHistoryState = currentHistoryState && typeof currentHistoryState === "object" ? (currentHistoryState as Record<string, unknown>) : {};
  const nextHistoryState = { ...preservedHistoryState, [CALENDAR_HISTORY_DEPTH_KEY]: Math.max(0, depth) };
  const nextUrl = `${url.pathname}${url.search}${url.hash}`;

  if (method === "push") window.history.pushState(nextHistoryState, "", nextUrl);
  else window.history.replaceState(nextHistoryState, "", nextUrl);
}

function calendarHistoryDepth(): number {
  const historyState = window.history.state;
  if (!historyState || typeof historyState !== "object") return 0;
  const value = (historyState as Record<string, unknown>)[CALENDAR_HISTORY_DEPTH_KEY];
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0;
}

function isCalendarDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function calendarError(error: unknown, locale: Locale): string {
  const conflict = revisionNotice(error, locale);
  if (conflict) return conflict;
  const fallback = locale === "ar" ? "تعذر إكمال هذا الإجراء. حاول مرة أخرى." : "MARKOS could not complete that action. Try again.";
  if (!(error instanceof Error)) return fallback;
  if (locale === "ar" && error.message === "Choose a future date and time.") return "اختر تاريخاً ووقتاً في المستقبل.";
  return error.message || fallback;
}
