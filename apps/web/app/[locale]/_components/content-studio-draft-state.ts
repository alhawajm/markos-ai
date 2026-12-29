import type { Locale } from "@markos/shared-types";

const BAHRAIN_TIME_ZONE = "Asia/Bahrain";
const BAHRAIN_UTC_OFFSET = "+03:00";

export function plannedAtInputToIso(value: string): string | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new Error("Choose a valid planned date and time.");
  }

  const date = new Date(`${value}:00${BAHRAIN_UTC_OFFSET}`);
  if (!Number.isFinite(date.getTime()) || bahrainInputValue(date.toISOString()) !== value) {
    throw new Error("Choose a valid planned date and time.");
  }

  return date.toISOString();
}

export function bahrainInputValue(value: string): string {
  const date = new Date(value);
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    month: "2-digit",
    timeZone: BAHRAIN_TIME_ZONE,
    year: "numeric"
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function revisionNotice(error: unknown, locale: Locale): string | undefined {
  if (!error || typeof error !== "object" || !("code" in error) || error.code !== "CONTENT_REVISION_CONFLICT") return undefined;
  return locale === "ar"
    ? "تغيّرت المسودة. افتحها من جديد وراجع آخر نسخة قبل المتابعة."
    : "This draft changed. Reopen it and review the latest version before continuing.";
}
