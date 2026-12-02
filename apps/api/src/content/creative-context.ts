import { prisma } from "../db/prisma";
import { instagramMediaUrl } from "../instagram-learning/evidence";
import { readInstagramArtwork } from "../onboarding/instagram-profile-source";
import { getDecryptedCredential } from "../workspace/instagram-connection-service";
import { InstagramGraphClient } from "../workspace/instagram-graph-client";

export async function recentCreativeDirections(workspaceId: string, contentItemId: string) {
  const items = await prisma.contentMediaItem.findMany({
    where: {
      workspaceId,
      deletedAt: null,
      contentItemId: { not: contentItemId },
      contentItem: { deletedAt: null },
      mediaKind: "IMAGE",
      visualDirection: { not: null }
    },
    select: { title: true, visualDirection: true },
    distinct: ["contentItemId"],
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: 8
  });
  return items.map(({ title, visualDirection }) => ({ title, direction: visualDirection?.slice(0, 550) }));
}

export async function recentInstagramArtwork(workspaceId: string) {
  try {
    const credential = await getDecryptedCredential(workspaceId);
    if (!credential || credential.tokenExpiresAt <= new Date()) return [];
    const body = await new InstagramGraphClient().get(credential.providerAccountId, "media", credential.accessToken, {
      fields: "media_type,media_product_type,media_url,thumbnail_url",
      limit: "12"
    });
    if (!Array.isArray(body.data)) return [];
    const covers = new Map<string, string>();
    for (const item of body.data.slice(0, 12)) {
      if (!item || typeof item !== "object") continue;
      const url = instagramMediaUrl(item.media_type === "VIDEO" ? item.thumbnail_url : item.media_url);
      if (url) covers.set(url, typeof item.media_product_type === "string" ? item.media_product_type : String(item.media_type ?? ""));
    }
    const available = [...covers];
    const selected: typeof available = [];
    for (const cover of available) {
      if (!selected.some(([, format]) => format === cover[1])) selected.push(cover);
    }
    const sampled = [...selected, ...available.filter((cover) => !selected.includes(cover))].slice(0, 3);
    const images = await Promise.all(sampled.map(([url]) => readInstagramArtwork(url, 1_000_000)));
    return images.filter((image) => image !== null);
  } catch {
    // Connected-account inspiration is optional. The current brief and Vault still guide the draft.
    return [];
  }
}
