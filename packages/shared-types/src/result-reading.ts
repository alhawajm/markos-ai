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

type CampaignIdea = ReturnType<typeof workspaceCampaignPosts>[number];
type Translate = (en: string, ar: string) => string;

/** A suggestion from the brief, never an assertion about the owner's library. */
export function campaignShot(description: unknown) {
  if (typeof description !== "string") return null;
  const clauses = description
    .toLowerCase()
    .replace(/[\u064b-\u065f]/gu, "")
    .split(/[.!?؟؛،;\n]|(?:\bbut\b|لكن)/u);
  for (const clause of clauses) {
    if (
      /\b(?:no|not|without|avoid|optional|if available|existing|already|don't|don’t|could)\b|(?:^|\s)(?:لا|بدون|دون|تجنب|اختياري|إن توفرت|إذا توفرت|متاحة|سابقة)(?:\s|$)/u.test(
        clause
      )
    )
      continue;
    if (
      /\bfilm\s+(?:your|the|a|an|our|original|new|fresh)\b|\b(?:record|shoot) (?:a |an |your |the )?(?:(?:short|new|original|fresh|vertical) )?(?:video|clip|footage|reel)\b|\b(?:original|new|fresh|your own) (?:video|footage|clips?)\b|(?:^|\s)(?:سجل|صور|التقط) (?:مقطع|لقط|فيديو)|(?:لقطات|مقطع|فيديو) (?:أصلي|جديد)/u.test(
        clause
      )
    )
      return "clip";
    if (
      /\b(?:photograph (?:your|the|our|a)\b|(?:take|snap|capture) (?:a |an )?(?:new |fresh |original )?(?:photo|picture)|(?:original|new|fresh|your own) photo)|(?:^|\s)(?:التقط صورة|صورة (?:أصلية|جديدة))/u.test(
        clause
      )
    )
      return "photo";
  }
  return null;
}

type Preparation = NonNullable<import("./workspace-assistant").WorkspaceAssistantArtifact["preparation"]>;

/** Count briefs, not assets. Archived plans may only have partial post descriptions. */
export function campaignPreparation(posts: readonly unknown[]): Preparation {
  const result = { photos: 0, clips: 0, otherReels: 0 };
  for (const post of posts) {
    if (!post || typeof post !== "object" || !("description" in post) || typeof post.description !== "string" || !post.description.trim()) continue;
    const shot = campaignShot(post.description);
    if (shot === "photo") result.photos++;
    else if (shot === "clip") result.clips++;
    else if ("contentType" in post && post.contentType === "REEL") result.otherReels++;
  }
  return result;
}

/** Campaign storage uses an exclusive end. Display the last calendar day with a post. */
export function campaignLastDay(endsAt: string): Date {
  const last = new Date(endsAt);
  last.setUTCDate(last.getUTCDate() - 1);
  return last;
}

export function campaignPrepLine(prep: Preparation | undefined, t: Translate, pending = false) {
  if (!prep) return "";
  const { clips, photos, otherReels } = prep;
  return [
    photos ? t(photos === 1 ? "1 post to photograph" : photos + " posts to photograph", "منشورات تحتاج إلى صور " + photos.toLocaleString("ar")) : "",
    clips ? t(clips === 1 ? "1 post to film" : clips + " posts to film", "منشورات تحتاج إلى فيديو " + clips.toLocaleString("ar")) : "",
    otherReels && pending
      ? t(otherReels === 1 ? "1 Reel to start now" : otherReels + " Reels to start now", "ريل للبدء الآن " + otherReels.toLocaleString("ar"))
      : ""
  ]
    .filter(Boolean)
    .join(" · ");
}

export function campaignHandoff(id: string, idea: CampaignIdea, draftId: string | undefined, t: Translate) {
  const reference = draftId ? { contentItemId: draftId } : { campaignId: id, week: idea.week, actionIndex: idea.actionIndex };
  const message = draftId
    ? t("Let’s work on “" + idea.title + "”.", "لنواصل العمل على «" + idea.title + "».")
    : t("Prepare “" + idea.title + "” from this campaign.", "جهّز «" + idea.title + "» من هذه الحملة.");
  return [reference, message, idea.title] as const;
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
  const next = draft ?? pending.find(({ idea }) => !campaignShot(idea.description)) ?? pending[0];
  const remaining = pending.length;
  const prep = campaignPreparation(pending.map((slot) => slot.idea));
  const status = [
    remaining ? t(remaining === 1 ? "1 idea to prepare" : remaining + " ideas to prepare", "أفكار للتجهيز " + remaining.toLocaleString("ar")) : "",
    campaignPrepLine(prep, t, true)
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
  return {
    status,
    next: next.idea,
    draftId: draft?.item?.id,
    action: draft
      ? t("Continue your draft", "تابع مسودتك") + " · " + next.idea.title
      : t("Prepare day " + next.idea.day, "تجهيز اليوم " + next.idea.day.toLocaleString("ar")) +
        (ideas.some((idea) => idea.day === next.idea.day && idea.actionIndex !== next.idea.actionIndex) ? " · " + next.idea.title : "")
  };
}
