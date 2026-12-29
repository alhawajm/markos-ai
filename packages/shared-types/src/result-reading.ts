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
