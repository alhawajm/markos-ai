import { z } from "zod";
import { resolveModelSetting } from "../admin/model-settings-service";
import { AiServiceRequestError, requestAi } from "./request";

export { assistantResultSchema as conversationResultSchema } from "@markos/validation";
import { assistantResultSchema as conversationResultSchema } from "@markos/validation";
import type { MarkosAuthoringSnapshot } from "@markos/shared-types";

const responseSchema = z
  .object({
    model: z.string().min(1),
    prompt_version: z.string().min(1),
    tokens_in: z.number().int().nonnegative(),
    tokens_out: z.number().int().nonnegative(),
    result: conversationResultSchema
  })
  .strict();

export async function respondToConversation(input: {
  workspace_id: string;
  locale: string;
  message: string;
  current: MarkosAuthoringSnapshot;
  context: object;
  instagramArtwork?: Array<{ mimeType: string; base64Data: string }>;
  history: Array<{ role: string; text: string }>;
  summary: string;
}) {
  const { instagramArtwork, ...rest } = input;
  const body = { ...rest, model: await resolveModelSetting("LLM_PRIMARY_MODEL") };
  const parse = (value: unknown) => responseSchema.parse(value);
  try {
    return await requestAi("/ai/content/conversation", {
      body: { ...body, ...(instagramArtwork?.length ? { instagram_artwork: instagramArtwork } : {}) },
      parse
    });
  } catch (error) {
    // The previous AI deployment rejects the optional field before invoking a model.
    if (instagramArtwork?.length && error instanceof AiServiceRequestError && error.statusCode === 422 && error.code === "AI_SERVICE_ERROR")
      return requestAi("/ai/content/conversation", { body, parse });
    throw error;
  }
}
