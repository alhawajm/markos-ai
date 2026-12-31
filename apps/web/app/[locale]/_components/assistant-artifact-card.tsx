import { campaignLastDay, campaignPrepLine, type Locale, type WorkspaceAssistantArtifact } from "@markos/shared-types";
import { ArrowUpRight, ChevronDown } from "lucide-react";
export function AssistantArtifactCard({
  artifact,
  locale,
  expanded,
  toggle
}: {
  artifact: WorkspaceAssistantArtifact;
  locale: Locale;
  expanded?: boolean;
  toggle?: () => void;
}) {
  const ar = locale === "ar",
    campaign = artifact.kind === "CAMPAIGN",
    content = artifact.kind === "CONTENT";
  const preparation = campaign && !expanded && campaignPrepLine(artifact.preparation, (en, arabic) => (ar ? arabic : en));
  const label = campaign ? (ar ? "حملة" : "Campaign") : content ? (ar ? "مسودة محتوى" : "Content draft") : ar ? "استراتيجية" : "Strategy";
  const href = campaign
    ? `/${locale}/app/campaigns?campaign=${artifact.id}`
    : content
      ? `/${locale}/app/content-studio?item=${artifact.id}`
      : `/${locale}/app/strategy?plan=${artifact.id}`;
  return (
    <a
      className="workspace-artifact-card"
      dir={ar ? "rtl" : "ltr"}
      href={href}
      aria-label={`${ar ? "فتح" : "Open"} ${artifact.title || label}`}
      aria-expanded={toggle ? expanded : undefined}
      onClick={
        toggle
          ? (event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              toggle();
            }
          : undefined
      }
    >
      <small>
        {label}
        {artifact.contentType ? ` · ${artifact.contentType}` : ""}
      </small>
      <h3 dir="auto">{artifact.title || label}</h3>
      {artifact.summary && !campaign ? <p dir="auto">{artifact.summary}</p> : null}
      {campaign ? (
        <div className="workspace-artifact-stats">
          {artifact.postCount !== undefined ? (
            <span>
              <strong>{artifact.postCount.toLocaleString(locale)}</strong>
              {ar ? "منشورات" : "posts"}
            </span>
          ) : null}
          {artifact.durationDays ? (
            <span>
              <strong>{artifact.durationDays.toLocaleString(locale)}</strong>
              {ar ? "أيام" : "days"}
            </span>
          ) : null}
          {artifact.publishesPerDay ? (
            <span>
              <strong>{artifact.publishesPerDay.toLocaleString(locale)}</strong>
              {ar ? "يوميًا" : "per day"}
            </span>
          ) : null}
        </div>
      ) : null}
      {preparation ? <p>{preparation}</p> : null}
      {artifact.startsAt ? (
        <small>
          {new Date(artifact.startsAt).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Bahrain" })}
          {artifact.endsAt ? ` – ${campaignLastDay(artifact.endsAt).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Bahrain" })}` : ""}
        </small>
      ) : null}
      <span className="workspace-artifact-open">
        {toggle
          ? expanded
            ? ar
              ? "إخفاء التفاصيل"
              : "Hide details"
            : campaign
              ? ar
                ? "عرض الخطة"
                : "View plan"
              : ar
                ? "مراجعة هنا"
                : "Review here"
          : campaign
            ? ar
              ? "فتح الحملة"
              : "Open campaign"
            : content
              ? ar
                ? "فتح المسودة"
                : "Open draft"
              : ar
                ? "فتح الاستراتيجية"
                : "Open strategy"}
        {toggle ? <ChevronDown size={17} style={{ transform: expanded ? "rotate(180deg)" : undefined }} /> : <ArrowUpRight size={18} />}
      </span>
    </a>
  );
}
