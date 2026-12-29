import type { BusinessKnowledgeRecord, WorkspaceAssistantTurn } from "./index";
export const maxPostPhotos = 5;
export const postRatios = ["1:1", "4:5", "3:4"] as const;
export const postStyles = ["editorial", "soft", "hybrid"] as const;
export const postFonts = ["regular", "bold", "compact"] as const;
export type PostRatio = (typeof postRatios)[number];
export type PostStyle = (typeof postStyles)[number];
export type PostFont = (typeof postFonts)[number];

export const postLayouts = ["edge", "banner", "float"] as const;
export type PostLayout = (typeof postLayouts)[number];
export interface PostArtwork {
  layout?: PostLayout;
  accent?: string;
  ratio: PostRatio;
  style: PostStyle;
  font: PostFont;
  title: string;
  detail: string;
  zoom: number;
  strokes: { x: number; y: number }[][];
}

export type PostArtworkSource = { photoBase64: string } | { mediaAssetId: string };

// Original MARKOS recipe copy. These are layout references, with no bundled stock imagery.
export const postTemplates = [
  {
    id: "special",
    en: "Daily special",
    ar: "عرض اليوم",
    recipe: "One hero photo, an offer headline, one detail line, and a simple call to action.",
    style: "hybrid",
    terms: /\b(?:food|menu|cafe|bakery|sale|specials?|offers?)\b|عرض|قهوة|مطعم|مخبز/i
  },
  {
    id: "opening",
    en: "Opening hours",
    ar: "ساعات العمل",
    recipe: "Full-bleed photo, a clear hours headline, then exact days and times. Never guess missing hours.",
    style: "editorial",
    terms: /\b(?:hours?|opening|schedule|timings?|closed|closing)\b|أوقات|ساعات|دوام/i
  },
  {
    id: "event",
    en: "Event announcement",
    ar: "إعلان فعالية",
    recipe: "Lead with the event name, followed by confirmed date and location, then the next action.",
    style: "editorial",
    terms: /\bevents?\b|launch|workshop|webinar|conference|festival|مهرجان|مؤتمر|افتتاح|فعالية|ورشة/i
  },
  {
    id: "product",
    en: "Product spotlight",
    ar: "تسليط الضوء على منتج",
    recipe: "Let one product photo lead. Add the name, one factual benefit, and an optional short call to action.",
    style: "soft",
    terms: /product|\bshop\b|handmade|homemade|collection|store|boutique|fashion|jewell?ery|flowers?|أزياء|ورد|منتج|متجر|مجموعة/i
  },
  {
    id: "tip",
    en: "Quick tip",
    ar: "نصيحة سريعة",
    recipe: "Use a short headline for the tip and one concise explanation. Leave generous space around the text.",
    style: "soft",
    terms: /\btips?\b|tutorial|lesson|\bhow to\b|نصيحة|خطوات|طريقة/i
  },
  {
    id: "legacy",
    en: "Lasting impact",
    ar: "أثر باقٍ",
    style: "editorial",
    terms: /legacy|impact|pioneer|honou?r|women|fingerprint|بصمة|رائدات|المرأة|تكريم/i,
    recipe: "Portrait-led story. Show a concrete human contribution or its effect. Treat metaphors as meaning, avoid repeated literal symbols."
  },
  {
    id: "process",
    en: "Behind the scenes",
    ar: "خلف الكواليس",
    style: "hybrid",
    terms: /making|behind|craft|baking|baker|kitchen|process|صناعة|مراحل|كواليس|مطبخ|حرف/i,
    recipe: "Show a genuine step in making the work, with a tight detail crop and one useful observation."
  },
  {
    id: "invite",
    en: "Save the date",
    ar: "احفظ الموعد",
    style: "hybrid",
    terms: /invitation|save the date|register|\bbook\b|ticket|rsvp|ندوة|دعوة|حجز|سجّل/i,
    recipe: "Make a direct invitation, put verified date and place in the detail line, and keep the subject clear of type."
  },
  {
    id: "founder",
    en: "Meet the team",
    ar: "تعرّف على الفريق",
    style: "soft",
    terms: /team|founder|owner|people|portrait|women|about us|فريق|مؤسس|رائدات|قصتنا/i,
    recipe: "Candid human perspective on a day at work. Use real supplied details and avoid invented names and quotes."
  },
  {
    id: "service",
    en: "How it works",
    ar: "كيف نساعدك",
    style: "hybrid",
    terms: /service|booking|appointment|consult|clinic|salon|class|training|عيادة|صالون|\bhow it works\b|خدم|دورة|موعد|حجز|تدريب/i,
    recipe: "Show what a customer can expect, pair a useful outcome with a clear first step."
  },
  {
    id: "detail",
    en: "In the details",
    ar: "عن قرب",
    style: "editorial",
    terms: /detail|texture|clothing|beauty|jewell?ery|restaurant|coffee|cake|تفاصيل|أزياء|جمال|عطور|منتج|كيك/i,
    recipe: "A tactile close-up with negative space. Pick one specific material, flavour or distinguishing feature."
  },
  {
    id: "question",
    en: "Start a conversation",
    ar: "سؤال للجمهور",
    style: "soft",
    terms: /question|poll|audience|community|opinions|engage|مجتمع|سؤال|تفاعل|جمهور/i,
    recipe: "Ask one short question relevant to the brief, then invite a specific response."
  }
] as const;

export type PostTemplate = (typeof postTemplates)[number];
export type DesignContext = { discussion: string; identity: string; name: string; accent?: string };
const colorNames: Record<string, string> = {
  black: "#191919",
  white: "#ffffff",
  red: "#c23b39",
  green: "#217858",
  blue: "#2769bc",
  pink: "#dc82a3",
  navy: "#19294b",
  purple: "#784995",
  gold: "#c5a154",
  orange: "#da7027",
  teal: "#0d797c",
  brown: "#76432e",
  beige: "#e4d7bf",
  أسود: "#191919",
  أبيض: "#ffffff",
  أحمر: "#c23b39",
  أخضر: "#217858",
  أزرق: "#2769bc",
  وردي: "#dc82a3",
  ذهبي: "#c5a154",
  بنفسجي: "#784995"
};
function brandColor(input: unknown) {
  for (const color of Array.isArray(input) ? input : [input]) {
    if (typeof color !== "string") continue;
    const hex = color.match(/#([a-f0-9]{6}|[a-f0-9]{3})\b/i)?.[1];
    if (hex) return "#" + (hex.length === 3 ? Array.from(hex, (x) => x + x).join("") : hex);
    const name = color.trim().toLowerCase();
    if (Object.hasOwn(colorNames, name)) return colorNames[name];
  }
  return undefined;
}
/** Only previous messages in this thread can shape this turn, never a later answer. */
export function designContext(
  knowledge: BusinessKnowledgeRecord | undefined,
  workspace: string,
  turns: WorkspaceAssistantTurn[] = [],
  turnId?: string
): DesignContext {
  const modules = knowledge?.approved ? knowledge.modules : undefined;
  const brand = modules?.brand;
  const name = String(modules?.company?.name || workspace).slice(0, 100);
  const identity = [
    name,
    modules?.company?.industry,
    brand?.aestheticWords,
    brand?.colors,
    brand?.fonts,
    brand?.toneWords,
    modules?.objectives?.contentDirection
  ]
    .flat()
    .filter((v) => typeof v === "string")
    .join(" · ")
    .slice(0, 380);
  const index = turns.findIndex((t) => t.id === turnId);
  const discussion =
    index <= 0
      ? ""
      : turns
          .slice(0, index)
          .filter((t) => t.chatId === turns[index]?.chatId && t.status !== "FAILED")
          .slice(-4)
          .map((t) => [t.message, t.reply].filter(Boolean).join(" ").slice(0, 180))
          .join("\n")
          .slice(-480);
  const accent = brandColor(brand?.colors);
  return { name, identity, discussion, ...(accent ? { accent } : {}) };
}
// Complementary ideas keep the shortlist on topic when only one recipe matches a brief.
const related: Record<PostTemplate["id"], PostTemplate["id"][]> = {
  opening: ["invite", "service", "special"],
  special: ["detail", "process", "product"],
  event: ["invite", "founder", "question"],
  invite: ["event", "question", "founder"],
  tip: ["process", "question", "service"],
  legacy: ["founder", "question", "process"],
  founder: ["legacy", "process", "question"],
  process: ["detail", "founder", "tip"],
  product: ["detail", "process", "special"],
  service: ["tip", "founder", "process"],
  detail: ["product", "process", "special"],
  question: ["tip", "founder", "legacy"]
};
function pickedTemplate(request: string) {
  const selected = request
    .split("\n")
    .reverse()
    .find((line) => /^(?:design a post(?: for)?|صمّم منشوراً(?: بعنوان)?)\s*[:：]/iu.test(line.trim()));
  return selected && postTemplates.find((t) => selected.toLowerCase().includes(t.en.toLowerCase()) || selected.includes(t.ar));
}
export function templateRequest(request: string, template: PostTemplate, ar: boolean) {
  const input = request.trim();
  const title = ar ? template.ar : template.en;
  const selection = (ar ? "صمّم منشوراً: " : "Design a post: ") + title;
  return !input || input.toLowerCase() === title.toLowerCase() ? selection : input + "\n" + selection;
}
export function recommendPostTemplates(request: string, limit = 3, context?: DesignContext, page = 0) {
  const recent = context?.discussion ?? "",
    identity = context?.identity ?? "";
  const seed = Array.from([request, recent, identity].join(" ")).reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 0);
  const selected = pickedTemplate(request);
  const ranked = postTemplates
    .map((template, i) => {
      const explicit = request.toLowerCase().includes(template.en.toLowerCase()) || request.includes(template.ar);
      const relevance =
        (selected === template ? 50 : 0) +
        (explicit ? 24 : 0) +
        (template.terms.test(request) ? 12 : 0) +
        (template.terms.test(recent) ? 5 : 0) +
        (template.terms.test(identity) ? 2 : 0);
      const tie = ((seed ^ Math.imul(i + 1, 2654435761)) >>> 0) / 4294967296;
      return { template, score: relevance + tie };
    })
    .sort((a, b) => b.score - a.score);
  const lead = ranked[0]!;
  if (lead.score >= 1) {
    for (const row of ranked) {
      if (related[lead.template.id].includes(row.template.id)) row.score += Math.min(3, Math.floor(lead.score) * 0.6);
    }
    ranked.sort((a, b) => b.score - a.score);
  }
  const offset = (page * limit) % ranked.length;
  return [...ranked.slice(offset), ...ranked.slice(0, offset)].slice(0, limit).map((r) => r.template);
}
export function layoutForTemplate(id?: string): PostLayout {
  if (["invite", "event", "service", "process"].includes(id ?? "")) return "banner";
  if (["product", "question", "tip", "special"].includes(id ?? "")) return "float";
  return "edge";
}
export function postDirections(request: string, context: DesignContext, page = 0, templateId?: string) {
  const ranked = recommendPostTemplates(request, postTemplates.length, context);
  const main = postTemplates.find((t) => t.id === templateId) ?? ranked[0]!;
  const forms = postLayouts.map((_, i) => postLayouts[(postLayouts.indexOf(layoutForTemplate(main.id)) + i) % 3]!);
  const styles = [main.style, ...postStyles.filter((style) => style !== main.style)];
  const options = [
    ["Photo story", "قصة مصوّرة", "Keep the subject above the lower third with type over the lower edge."],
    ["Masthead", "عنوان علوي", "Keep the upper third quiet for the headline. Show the subject below it."],
    ["Feature card", "بطاقة بارزة", "Frame the subject above an inset caption card with generous breathing room."],
    ["Close crop", "لقطة قريبة", "Crop tightly to a specific detail with a quiet lower edge."],
    ["Poster", "ملصق", "Build a striking poster, with strong scale contrast and upper negative space."],
    ["Cutout", "قصاصات", "Use bold shapes and paper textures with an inset text panel."]
  ] as const;
  return forms.map((layout, i) => {
    const index = postLayouts.indexOf(layout) + (page % 2) * 3;
    const [en, ar, direction] = options[index]!;
    const primary = i === 0 && page === 0 && (templateId || main.terms.test(request));
    if (i === 0 && !page && !templateId && /handmade|homemade|handcrafted|يدوي|منزلي/i.test(request))
      return {
        layout,
        style: styles[0]!,
        en: "Handmade",
        ar: "صنع يدوي",
        direction: "Show authentic craft and the maker's care. Use the supplied photo without invented product details."
      };
    return { layout, style: styles[(i + page) % 3]!, en: primary ? main.en : en, ar: primary ? main.ar : ar, direction };
  });
}
export function postBrief(
  request: string,
  context: DesignContext,
  choice: { template?: string; style: PostStyle; layout?: PostLayout; page?: number },
  ar: boolean,
  series?: { index: number; total: number }
) {
  const lead = recommendPostTemplates(request, 1, context)[0]!;
  const template =
    postTemplates.find((t) => t.id === choice.template) ||
    pickedTemplate(request) ||
    (lead.terms.test(request) || lead.terms.test(context.discussion) ? lead : undefined);
  const direction = postDirections(request, context, choice.page, choice.template).find((d) => d.layout === choice.layout);
  const instructions = [
    ar
      ? "اكتب عنواناً قصيراً ثم التفاصيل المؤكدة في سطر ثانٍ. لا تخترع أي معلومات."
      : "First line: brief headline. Second: verified facts only. Never invent dates or prices.",
    series &&
      `Post ${series.index + 1} of ${series.total}. ${series.index === series.total - 1 ? "Invite a specific next step." : ["Introduce the collection.", "Tell the story behind the work.", "Show its everyday value.", "Connect it to the audience."][series.index]} Keep a common voice. Never guess what the unseen photo shows.`,
    template?.recipe,
    direction?.direction,
    "Style: " + choice.style + ". Keep the company's identity. Use the latest request as the priority."
  ]
    .filter(Boolean)
    .join(" ");
  const brand = "Brand: " + context.identity.slice(0, 110);
  const recent = context.discussion ? "\nEarlier chat for context: " + context.discussion.slice(-210) : "";
  // The ideation API accepts 1,000 characters. Keep the end of a long request
  // (often a date or correction) and reserve space for the chosen design.
  const maxRequest = 1000 - instructions.length - brand.length - 2 - Math.min(120, recent.length);
  const brief = request.length <= maxRequest ? request : request.slice(0, maxRequest - 103) + " … " + request.slice(-100);
  const main = [brief, instructions, brand].join("\n").slice(0, 1000);
  return main + recent.slice(0, 1000 - main.length);
}
export function editedPostCopy(value: string) {
  return value
    .trim()
    .replace(
      /^(?:(?:edit|change|replace|update)\s+(?:the\s+)?(?:text|title|headline|details?)\s+(?:to|with)|(?:غيّر|غير|عدّل|عدل|استبدل)\s+(?:النص|العنوان|التفاصيل)\s+(?:إلى|الى))\s*[:：]?\s+(.+)$/iu,
      "$1"
    );
}

export const postRatiosByValue: Record<PostRatio, number> = { "1:1": 1, "4:5": 4 / 5, "3:4": 3 / 4 };
/** Match the 1080px JPEG subtitle margins. Longer copy grows the hit areas with the text. */
export function postTextRegions(artwork: PostArtwork) {
  const h = 1080 / postRatiosByValue[artwork.ratio];
  const len = Array.from(artwork.title).length;
  const headline = len > 74 || artwork.title.includes("\n") ? 42 : len > 44 ? 48 : 64;
  const detail = Array.from(artwork.detail).length > 86 ? 30 : 36;
  const lines = (text: string, chars: number) => text.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(Array.from(line).length / chars)), 0);
  const detailHeight = lines(artwork.detail, 45) * detail * 1.25;
  const titleHeight = Math.max(78, lines(artwork.title, 24) * headline);
  const banner = artwork.layout === "banner";
  const split = banner ? h * 0.11 + Math.ceil(len / 24) * headline + 12 : h * 0.935 - (artwork.detail ? detailHeight + 11 : 0);
  const start = Math.max(0, split - titleHeight - 28);
  const end = Math.min(h, split + Math.max(72, detailHeight + 28));
  return { top: start / h, height: (end - start) / h, title: (split - start) / (end - start) };
}
export const canPublishPostRatio = (ratio: PostRatio | undefined) => ratio !== "3:4";

export function wantsPostIdeas(text: string) {
  if (pickedTemplate(text)) return false;
  return /\b(?:ideas?|brainstorm|inspiration|templates?)\b|أفكار|افكار|قوالب|قالب|إلهام|الهام/i.test(text);
}

/** A quantity like "1 post per day" is a cadence, not a single image order. */
export function campaignPlanRequest(text: string) {
  const value = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[٠-٩۰-۹]/gu, (digit) => String(digit.charCodeAt(0) & 15))
    .replace(/[\u064b-\u065f\u0640]/gu, "")
    .replace(/[‐‑‒–—-]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  const duration = /(?:^|[^\d])(\d{1,3})\s*(?:days?\b|يوم|أيام|ايام)/u.exec(value);
  const daily =
    /(?:^|[^\d])(\d{1,2}|one|two|three)\s*(?:posts?|publications?|reels?|منشور(?:ات)?|بوست(?:ات)?)?\s*(?:per day\b|each day\b|a day\b|daily\b|\/\s*day\b|يوميا|في اليوم|كل يوم)/u.exec(
      value
    );
  // These hints recover old single-post routes. They never select a tool for a new Home message.
  const plan = /\b(?:plans?|planning|calendar|campaigns?|schedule)\b|خطة|خطه|تخطيط|حمل[ةه]|جدول|تقويم/u.test(value);
  const recurring =
    !!daily || /\b(?:daily posts?|posts? (?:daily|every day)|every (?:day|week)|weekly posts?)\b|منشور(?: واحد)? (?:يوميا|كل يوم)|منشورين يوميا/u.test(value);
  if (!((plan && recurring) || (duration && recurring) || /\b\d+ days? (?:plan|campaign|calendar)\b|(?:خطة|حملة) (?:لمدة )?\d+ يوم/u.test(value))) return;
  const days = Number(duration?.[1]);
  const count = Number(daily?.[1]?.replace("one", "1").replace("two", "2").replace("three", "3"));
  return {
    durationDays: ([3, 7, 14, 30, 60, 90] as const).find((n) => n === days),
    publishesPerDay: ([1, 2, 3] as const).find((n) => n === count)
  };
}

export function requestsPostDesign(text: string) {
  if (campaignPlanRequest(text)) return false;
  if (/\b(?:curate|campaign|strateg(?:y|ies)|carousels?|stories|reels?|videos?)\b|حمل[ةه]|استراتيجي|ريلز?|فيديو|ستوري/i.test(text)) return false;
  if (wantsPostIdeas(text) && /\bposts?\b|\btemplates?\b|منشور|قوالب|قالب/i.test(text)) return true;
  return /\b(?:design|make|create|draft|brainstorm)\b.{0,80}\bposts?\b|\bpost\s+(?:ideas?|templates?)\b|(?:صمم|تصميم|أنشئ|انشئ|إنشاء|انشاء|أفكار|افكار).{0,55}منشور/i.test(
    text
  );
}

export function postOverlayCopy(caption: string) {
  const lines = caption
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean);
  return {
    title: Array.from(lines[0] ?? "")
      .slice(0, 100)
      .join(""),
    detail: Array.from(lines.slice(1).find((line) => !/^#/.test(line)) ?? "")
      .slice(0, 190)
      .join("")
  };
}

// Photo sets share design decisions, but each item has its own revision and publication lifecycle.
export interface SeriesChoice {
  style: PostStyle;
  layout?: PostLayout;
  template?: string;
  page?: number;
  font: PostFont;
  ratio: PostRatio;
}
export async function preparePhotoPosts<Photo, Item extends { caption: string; status: string; mediaItems: { mediaAssetId?: string | null }[] }>(
  ids: readonly string[],
  photos: readonly Photo[],
  request: string,
  context: DesignContext,
  choice: SeriesChoice,
  arabic: boolean,
  actions: {
    load: (id: string) => Promise<Item>;
    hasPreview: (id: string) => Promise<boolean>;
    ideate: (topic: string) => Promise<{ caption: string }>;
    save: (item: Item, photo: Photo, artwork: PostArtwork, caption: string) => Promise<void>;
    progress: (index: number) => void;
  }
) {
  if (ids.length < 2 || ids.length > maxPostPhotos || ids.length !== photos.length || new Set(ids).size !== ids.length) throw new Error("Photo set mismatch");
  const failed: string[] = [];
  for (const [index, id] of ids.entries()) {
    actions.progress(index);
    try {
      const item = await actions.load(id);
      if (item.mediaItems[0]?.mediaAssetId || (await actions.hasPreview(id))) continue;
      if (!["DRAFT", "IN_REVIEW"].includes(item.status) || !item.mediaItems[0]) {
        failed.push(id);
        continue;
      }
      const topic = postBrief(request, context, choice, arabic, { index, total: ids.length });
      const caption = item.caption || (await actions.ideate(topic)).caption;
      const artwork: PostArtwork = {
        ...postOverlayCopy(caption),
        layout: choice.layout ?? layoutForTemplate(choice.template),
        ...(context.accent ? { accent: context.accent } : {}),
        style: choice.style,
        font: choice.font,
        ratio: choice.ratio,
        strokes: [],
        zoom: (choice.page ?? 0) % 2 && choice.layout === "edge" ? 1.25 : 1
      };
      await actions.save(item, photos[index]!, artwork, caption);
    } catch {
      failed.push(id);
    }
  }
  return failed;
}
export function postChoiceReplies(request: string, context: DesignContext, choice: Partial<SeriesChoice> & { stage: string }, ar: boolean) {
  const direction = postDirections(request, context, choice.page, choice.template).find((d) => d.style === choice.style);
  const font = { regular: ["Regular", "عادي"], bold: ["Bold", "عريض"], compact: ["Compact", "مضغوط"] };
  const ratio = { "1:1": ["Square", "مربّع"], "4:5": ["Portrait", "عمودي"], "3:4": ["Tall", "طولي"] };
  const replies: { stage: "style" | "font" | "ratio"; label: string }[] = [];
  if (direction && ["font", "ratio", "preview"].includes(choice.stage)) replies.push({ stage: "style", label: ar ? direction.ar : direction.en });
  if (choice.font && ["ratio", "preview"].includes(choice.stage)) replies.push({ stage: "font", label: font[choice.font][ar ? 1 : 0]! });
  if (choice.ratio && choice.stage === "preview") replies.push({ stage: "ratio", label: ratio[choice.ratio][ar ? 1 : 0]! });
  return replies;
}
