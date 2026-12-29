import { z } from "zod";
import { memoryUpdatesSchema } from "./personalization";
import { maxPostPhotos, taskIntents } from "@markos/shared-types";
export const workspaceCampaignPostSchema = z
  .object({ campaignId: z.string().uuid(), week: z.number().int().min(1).max(13), actionIndex: z.number().int().min(0).max(20) })
  .strict();
export const workspaceAssistantMessageSchema = z
  .object({
    requestId: z.string().uuid(),
    chatId: z.string().uuid().optional(),
    message: z.string().trim().min(1).max(4000),
    locale: z.enum(["en", "ar"]),
    intent: z.enum(taskIntents).optional(),
    home: z
      .object({ photoCount: z.number().int().min(0).max(maxPostPhotos), designHint: z.boolean() })
      .strict()
      .optional(),
    reference: z.union([workspaceCampaignPostSchema, z.object({ contentItemId: z.string().uuid() }).strict()]).optional()
  })
  .strict();
export const workspaceAssistantConfirmSchema = z.object({ confirmationToken: z.string().uuid() }).strict();
const proposalStartSchema = z.union([z.iso.date(), z.iso.datetime({ offset: true })]).transform((value) => new Date(value).toISOString());
export const workspaceAssistantResultSchema = z
  .object({
    reply: z.string().min(1).max(4000),
    memoryUpdates: memoryUpdatesSchema,
    suggestions: z.array(z.string().trim().min(1).max(160)).max(3).optional(),
    photoFlow: z.enum(["DESIGN", "ASK"]).nullish(),
    proposal: z
      .object({
        action: z.enum(["CONTENT", "EDIT_CONTENT", "CAMPAIGN", "STRATEGY"]),
        summary: z.string().min(1).max(1000),
        instruction: z.string().min(1).max(3500),
        contentType: z.enum(["POST", "CAROUSEL", "REEL", "STORY"]).nullable(),
        contentItemId: z.string().uuid().nullable(),
        durationDays: z.union([z.literal(3), z.literal(7), z.literal(14), z.literal(30), z.literal(60), z.literal(90)]).nullable(),
        startsAt: proposalStartSchema.nullable(),
        publishesPerDay: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable(),
        campaignPost: workspaceCampaignPostSchema.nullish()
      })
      .strict()
      .nullable()
  })
  .strict();
