import { afterEach, expect, it, vi } from "vitest";
import { instagramJpegFixture } from "./helpers/jpeg";

const mocks = vi.hoisted(() => ({ credential: vi.fn(), graph: vi.fn() }));
vi.mock("../src/workspace/instagram-connection-service", () => ({ getDecryptedCredential: mocks.credential }));
vi.mock("../src/workspace/instagram-graph-client", () => ({
  InstagramGraphClient: class {
    get = mocks.graph;
  }
}));

import { recentInstagramArtwork } from "../src/content/creative-context";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("samples recent connected-account covers across formats and keeps their download bounded", async () => {
  mocks.credential.mockResolvedValue({ providerAccountId: "account-1", accessToken: "fixture-token", tokenExpiresAt: new Date(Date.now() + 60000) });
  const image = (name: string) => `https://images.fbcdn.net/${name}.jpg`;
  mocks.graph.mockResolvedValue({
    data: [
      { media_type: "IMAGE", media_url: image("new") },
      { media_type: "IMAGE", media_url: image("older") },
      { media_type: "VIDEO", media_product_type: "REELS", thumbnail_url: image("reel") },
      { media_type: "CAROUSEL_ALBUM", media_url: image("carousel") },
      { media_type: "IMAGE", media_url: "https://example.test/unknown.jpg" }
    ]
  });
  const bytes = instagramJpegFixture(1080, 1350);
  const fetch = vi.fn(async (_url: string) => new Response(new Uint8Array(bytes), { headers: { "content-type": "image/jpeg" } }));
  vi.stubGlobal("fetch", fetch);

  const references = await recentInstagramArtwork("workspace-1");
  expect(mocks.credential).toHaveBeenCalledWith("workspace-1");
  const signal = mocks.graph.mock.calls[0]?.[4] as AbortSignal;
  expect(signal).toBeInstanceOf(AbortSignal);
  expect(mocks.graph).toHaveBeenCalledWith("account-1", "media", "fixture-token", expect.objectContaining({ limit: "12" }), signal);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([image("new"), image("reel"), image("carousel")]);
  expect(references).toEqual(Array.from({ length: 3 }, () => ({ mimeType: "image/jpeg", base64Data: bytes.toString("base64") })));
});

it("keeps creating with Vault context when connected-account visuals are unavailable", async () => {
  mocks.credential.mockResolvedValue(null);
  await expect(recentInstagramArtwork("unconnected-workspace")).resolves.toEqual([]);
  expect(mocks.graph).not.toHaveBeenCalled();
});
