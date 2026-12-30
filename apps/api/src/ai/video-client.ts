import { z } from "zod";
import { requestAi, requestAiBinary } from "./request";
import type { VideoRenderPlan } from "./video-plan-client";

const videoJobResponseSchema = z.object({
  provider_job_id: z.string().min(1).max(240),
  status: z.enum(["queued", "in_progress", "completed", "failed"]),
  progress: z.number().int().min(0).max(100),
  model: z.string().min(1).max(200),
  duration_seconds: z.number().int().positive().max(60),
  width: z.number().int().positive().max(2_560),
  height: z.number().int().positive().max(2_560),
  error_code: z.string().max(160).nullable().optional(),
  error_message: z.string().max(500).nullable().optional(),
  retryable: z.boolean().nullable().optional()
});

export type VideoProviderJob = z.infer<typeof videoJobResponseSchema>;

export function renderMotionReel(
  input: Omit<import("@markos/shared-types").MotionReelOptions, "sceneArtworkIds" | "artworkMediaAssetId"> & {
    imageBase64?: string;
    scenes?: (string | null)[];
    videoSlots?: number[];
    durationSeconds: 4 | 8 | 12;
  }
): Promise<Buffer> {
  return requestAiBinary("/ai/videos/motion", {
    image_base64: input.imageBase64,
    scenes: input.scenes,
    ...(input.videoSlots?.length ? { video_slots: input.videoSlots, clip_audio: input.clipAudio ?? false } : {}),
    transition: input.transition,
    artwork_style: input.artworkStyle,
    palette: input.palette,
    music: input.music,
    voice: input.voice,
    text_cards: input.textCards,
    duration_seconds: input.durationSeconds
  });
}

export function startVideoGeneration(input: { durationSeconds: 4 | 8 | 12; prompt: string; workspaceId: string }): Promise<VideoProviderJob> {
  return requestAi("/ai/videos/start", {
    body: {
      duration_seconds: input.durationSeconds,
      prompt: input.prompt,
      workspace_id: input.workspaceId
    },
    parse: (value) => videoJobResponseSchema.parse(value)
  });
}

export function getVideoGenerationStatus(providerJobId: string): Promise<VideoProviderJob> {
  return requestAi("/ai/videos/status", {
    body: { provider_job_id: providerJobId },
    parse: (value) => videoJobResponseSchema.parse(value)
  });
}

export function downloadGeneratedVideo(providerJobId: string, renderPlan?: VideoRenderPlan, durationSeconds: 4 | 8 | 12 = 8): Promise<Buffer> {
  return requestAiBinary("/ai/videos/download", {
    provider_job_id: providerJobId,
    ...(renderPlan ? { render_plan: renderPlan, duration_seconds: durationSeconds } : {})
  });
}
