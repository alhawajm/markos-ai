import type { MotionReelOptions } from "@markos/shared-types";
import { renderMotionReel } from "../ai/video-client";
import { prisma } from "../db/prisma";
import { readStoredMedia } from "./storage-service";
import { MediaAssetNotFoundError } from "./media-service";

export async function renderStoryboard(workspaceId: string, options: MotionReelOptions, durationSeconds: 4 | 8 | 12) {
  const images = new Map<string, string>();
  const clips = new Set<string>();
  async function image(id: string) {
    const cached = images.get(id);
    if (cached) return cached;
    const asset = await prisma.mediaAsset.findFirst({
      where: {
        id,
        workspaceId,
        deletedAt: null,
        mimeType: { in: options.sceneArtworkIds ? ["image/jpeg", "video/mp4"] : ["image/jpeg"] },
        sizeBytes: { lte: 8_000_000 }
      }
    });
    if (!asset?.s3Key || asset.s3Key.startsWith("external:")) throw new MediaAssetNotFoundError();
    const encoded = (await readStoredMedia(workspaceId, asset.s3Key)).toString("base64");
    if (asset.mimeType === "video/mp4") clips.add(id);
    images.set(id, encoded);
    return encoded;
  }
  const { textCards, artworkMediaAssetId, sceneArtworkIds, ...settings } = options;
  if (artworkMediaAssetId) return renderMotionReel({ imageBase64: await image(artworkMediaAssetId), durationSeconds, textCards, ...settings });
  const scenes = [];
  for (const id of sceneArtworkIds ?? []) scenes.push(id ? await image(id) : null);
  const videoSlots = options.sceneArtworkIds?.flatMap((id, i) => (id && clips.has(id) ? [i] : [])) ?? [];
  return renderMotionReel({ scenes, durationSeconds, textCards, ...settings, ...(videoSlots.length ? { videoSlots } : {}) });
}
