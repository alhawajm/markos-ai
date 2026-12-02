import { z } from "zod";
import { memoryUpdatesSchema } from "./personalization";
import { taskIntents } from "@markos/shared-types";
export const workspaceAssistantMessageSchema = z
  .object({
    requestId: z.string().uuid(),
    chatId: z.string().uuid().optional(),
    message: z.string().trim().min(1).max(4000),
    locale: z.enum(["en", "ar"]),
    intent: z.enum(taskIntents).optional()
  })
  .strict();
export const workspaceAssistantConfirmSchema = z.object({ confirmationToken: z.string().uuid() }).strict();
const proposalStartSchema = z.union([z.iso.date(), z.iso.datetime({ offset: true })]).transform((value) => new Date(value).toISOString());
export const workspaceAssistantResultSchema = z
  .object({
    reply: z.string().min(1).max(4000),
    memoryUpdates: memoryUpdatesSchema,
    proposal: z
      .object({
        action: z.enum(["CONTENT", "EDIT_CONTENT", "CAMPAIGN", "STRATEGY"]),
        summary: z.string().min(1).max(1000),
        instruction: z.string().min(1).max(3500),
        contentType: z.enum(["POST", "CAROUSEL", "REEL", "STORY"]).nullable(),
        contentItemId: z.string().uuid().nullable(),
        durationDays: z.union([z.literal(3), z.literal(7), z.literal(14), z.literal(30), z.literal(60), z.literal(90)]).nullable(),
        startsAt: proposalStartSchema.nullable(),
        publishesPerDay: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable()
      })
      .strict()
      .nullable()
  })
  .strict();
