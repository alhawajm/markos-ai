import type { AssistantResult } from "@markos/validation";
import type { AssistantCreationIdea } from "@markos/shared-types";

export function assistantCreationIdeas(result: AssistantResult): AssistantCreationIdea[] {
  const ideas = new Map<string, AssistantCreationIdea>();
  for (const op of result.operations) {
    if (op.type === "addMediaItem" && op.visualDirection) {
      ideas.set(op.ref, { ...(op.title ? { title: op.title } : {}), description: op.visualDirection });
    } else if (op.type === "updateMediaItem" && op.field === "visualDirection" && typeof op.value === "string" && op.value.trim()) {
      ideas.set(op.itemId, { ...ideas.get(op.itemId), description: op.value });
    }
  }
  return Array.from(ideas.values()).slice(0, 10);
}

/** A short, server-authored preview of executable actions; never trusts provider claims. */
export function assistantProposal(
  result: AssistantResult,
  locale: string,
  media: Array<{ id: string; position: number; mediaAssetId: string | null; mediaKind: "IMAGE" | "VIDEO" | null }>,
  warnings: string[] = []
) {
  const ar = locale === "ar";
  const lines: string[] = [];
  if (result.conversion)
    lines.push(ar ? `تغيير صيغة المحتوى إلى ${result.conversion.contentType}.` : `Change format to ${result.conversion.contentType.toLowerCase()}.`);
  const caption = result.operations.find((op) => op.type === "updateContent" && op.field === "caption");
  if (caption?.type === "updateContent")
    lines.push(`${ar ? "النص" : "Caption"}: ${String(caption.value ?? "").slice(0, 180)}${String(caption.value ?? "").length > 180 ? "…" : ""}`);
  if (result.operations.some((op) => /Reel/.test(op.type))) lines.push(ar ? "تحديث سيناريو الريل." : "Update the Reel script.");
  if (result.operations.some((op) => op.type === "addMediaItem" || op.type === "removeMediaItem" || op.type === "reorderMediaItems"))
    lines.push(ar ? "تحديث ترتيب الشرائح ومحتواها." : "Update the slides and their order.");
  for (const target of result.generation.length > 3 ? [] : result.generation) {
    const item = media.find((m) => m.id === target.itemId);
    const label =
      media.length > 1 || target.itemId.startsWith("$")
        ? ar
          ? ` للشريحة ${item ? item.position + 1 : result.generation.indexOf(target) + 1}`
          : ` for slide ${item ? item.position + 1 : result.generation.indexOf(target) + 1}`
        : "";
    if (item?.mediaKind === "VIDEO") lines.push(ar ? "إنشاء فيديو لتراجعه في المسودة." : "Make a video for you to preview.");
    else if (item?.mediaAssetId && target.imageMode !== "NEW") lines.push(ar ? `تعديل التصميم الحالي${label}.` : `Edit the current artwork${label}.`);
    else lines.push(ar ? `إنشاء تصميم جديد${label}.` : `Make new artwork${label}.`);
  }
  if (result.generation.length > 3)
    lines.push(ar ? `تجهيز التصاميم لـ ${result.generation.length} شرائح.` : `Prepare artwork for ${result.generation.length} slides.`);
  if (!lines.length && result.operations.length) lines.push(ar ? "تحديث تفاصيل المسودة وفق طلبك." : "Update the draft details you requested.");
  return [...lines, ...warnings];
}
