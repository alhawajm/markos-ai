import { workspaceCampaignPosts } from "./workspace-assistant";
import type { CampaignPlan } from "./index";

/** Keep stable source coordinates even with multiple slots per day or a partial final week. */
export function campaignWeeks(plan: Pick<CampaignPlan, "weeklyCadence">) {
  const posts = workspaceCampaignPosts(plan);
  const weeks = new Map<number, typeof posts>();
  for (const post of posts) {
    let group = weeks.get(post.week);
    if (!group) {
      group = [];
      weeks.set(post.week, group);
    }
    group.push(post);
  }
  return [...weeks].map(([week, ideas]) => ({ week, ideas }));
}

export type ReadingBlock = { heading?: string; text: string };
/** A display-only view. Preserve the complete brief, dates, names, and original stored copy. */
export function readingBlocks(copy: string): ReadingBlock[] {
  const output: ReadingBlock[] = [];
  for (const raw of copy.split(/\r?\n/u)) {
    const line = raw.trim();
    if (!line) continue;
    const marked = /^(?:#{1,4}\s+(.+)|(?:[-*•]\s+|\d+[.)]\s+)?\*\*(.{1,90}?)\*\*(?:\s*[-–—:]\s*|\s+|$)(.*))$/u.exec(line);
    let heading = marked?.[1] ?? marked?.[2];
    const body = (marked ? (marked[3] ?? "") : line).replace(/\*\*([^*\n]+)\*\*/gu, "$1");
    if (!body && heading) output.push({ heading, text: "" });
    let paragraph = "";
    for (const fragment of body.match(/.+?(?:[.!?؟。](?=\s)|$)/gu) ?? []) {
      const sentence = fragment.trim();
      if (paragraph && paragraph.length + sentence.length > 155 && !/(?:\b[A-Z]|Dr|Mr|Mrs|Ms|e\.g|i\.e)\.$/u.test(paragraph)) {
        output.push({ ...(heading ? { heading } : {}), text: paragraph });
        heading = undefined;
        paragraph = "";
      }
      paragraph += (paragraph ? " " : "") + sentence;
    }
    if (paragraph) output.push({ ...(heading ? { heading } : {}), text: paragraph });
  }
  return output;
}

/** A single next action for the week on screen. Never mutate a draft or advance approval here. */
export function campaignNextStep(
  ideas: ReturnType<typeof workspaceCampaignPosts>,
  items: Pick<import("./index").ContentRecord, "id" | "status" | "campaignWeek" | "campaignActionIndex">[],
  t: (en: string, ar: string) => string
) {
  const slots = ideas.map((idea) => ({ idea, item: items.find((item) => item.campaignWeek === idea.week && item.campaignActionIndex === idea.actionIndex) }));
  const pending = slots.filter((slot) => !slot.item);
  const draft = slots.find((slot) => slot.item && (slot.item.status === "DRAFT" || slot.item.status === "IN_REVIEW"));
  const next = draft ?? pending[0];
  const remaining = pending.length;
  const reels = pending.filter((slot) => slot.idea.contentType === "REEL").length;
  const status = [
    remaining ? t(remaining === 1 ? "1 idea to prepare" : remaining + " ideas to prepare", "أفكار للتجهيز " + remaining.toLocaleString("ar")) : "",
    reels ? t(reels === 1 ? "1 Reel" : reels + " Reels", "ريل " + reels.toLocaleString("ar")) : ""
  ]
    .filter(Boolean)
    .join(" · ");
  if (!next) {
    if (slots.some((slot) => slot.item?.status === "FAILED"))
      return { status: t("A post failed. Check it in Calendar before retrying.", "تعذّر نشر أحد المنشورات. راجعه في التقويم قبل المحاولة مجددًا.") };
    if (slots.some((slot) => slot.item?.status === "APPROVED"))
      return { status: t("Ready to schedule. Choose a time in Calendar.", "جاهز للجدولة. اختر الوقت من التقويم.") };
    return { status: slots.length ? t("Every post here is scheduled or published.", "كل المنشورات هنا مجدولة أو منشورة.") : "" };
  }
  return { status, next: next.idea, action: draft ? t("Continue your draft", "تابع مسودتك") : t("Start here", "ابدأ هنا") };
}
