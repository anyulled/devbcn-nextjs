/** @jest-environment node */

import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

import { screenFlickrCandidate } from "@/lib/social-planner/ai-vision";
import { listFlickrPhotosForYear, mirrorFlickrPhotoToStorage } from "@/lib/social-planner/flickr";

describe("Flickr Pro gallery & Groq Vision screening", () => {
  const originalFetch = globalThis.fetch;
  const originalFlickrKey = process.env.FLICKR_API_KEY;
  const originalFlickrNsid = process.env.FLICKR_USER_NSID;
  const originalGroqKey = process.env.GROQ_API_KEY;

  beforeEach(() => {
    process.env.FLICKR_API_KEY = "flickr-key";
    process.env.FLICKR_USER_NSID = "123456@N01";
    process.env.GROQ_API_KEY = "groq-key";
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.FLICKR_API_KEY = originalFlickrKey;
    process.env.FLICKR_USER_NSID = originalFlickrNsid;
    process.env.GROQ_API_KEY = originalGroqKey;
    jest.restoreAllMocks();
  });

  it("queries flickr.photosets.getList and photosets.getPhotos sorted by photoCount without calling flickr.photos.search", async () => {
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            stat: "ok",
            photosets: {
              photoset: [
                { id: "set-headshots", title: { _content: "DevBcn 2026 - Headshots" }, photos: 79 },
                { id: "set-day1", title: { _content: "DevBcn 2026 - Day one" }, photos: 3112 },
                { id: "set-2025", title: { _content: "DevBcn 2025 - Day one" }, photos: 209 },
              ],
            },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            stat: "ok",
            photoset: {
              page: "1",
              pages: "63",
              total: "3112",
              photo: [
                {
                  id: "998877",
                  title: "Keynote Crowd",
                  datetaken: "2026-06-16 10:00:00",
                  tags: "devbcn keynote",
                  description: { _content: "Full auditorium" },
                  url_c: "https://live.staticflickr.com/65535/998877_c.jpg",
                },
              ],
            },
          }),
          { status: 200 }
        )
      );

    globalThis.fetch = fetchMock;

    const result = await listFlickrPhotosForYear({ year: 2026, page: 1 });

    expect(result.source).toBe("photoset");
    expect(result.page).toBe(1);
    expect(result.pages).toBe(63);
    expect(result.total).toBe(3112);
    expect(result.photosetId).toBe("set-day1");
    expect(result.photosetTitle).toBe("DevBcn 2026 - Day one");
    expect(result.availablePhotosets).toEqual([
      { id: "set-day1", title: "DevBcn 2026 - Day one", photoCount: 3112 },
      { id: "set-headshots", title: "DevBcn 2026 - Headshots", photoCount: 79 },
    ]);
    expect(result.photos).toHaveLength(1);
    expect(result.photos[0].previewUrl).toBe("https://live.staticflickr.com/65535/998877_c.jpg");
    expect(String(fetchMock.mock.calls[0][0])).toContain("method=flickr.photosets.getList");
    expect(String(fetchMock.mock.calls[1][0])).toContain("method=flickr.photosets.getPhotos");
    expect(String(fetchMock.mock.calls[1][0])).toContain("photoset_id=set-day1");
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("flickr.photos.search"))).toBe(false);
  });

  it("loads the explicitly requested photosetId", async () => {
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            stat: "ok",
            photosets: {
              photoset: [
                { id: "set-headshots", title: { _content: "DevBcn 2026 - Headshots" }, photos: "79" },
                { id: "set-day1", title: { _content: "DevBcn 2026 - Day one" }, photos: 3112 },
              ],
            },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            stat: "ok",
            photoset: {
              page: 1,
              pages: 2,
              total: 79,
              photo: [{ id: "112233", title: "Speaker Portrait", url_l: "https://live.staticflickr.com/65535/112233_b.jpg" }],
            },
          }),
          { status: 200 }
        )
      );

    globalThis.fetch = fetchMock;

    const result = await listFlickrPhotosForYear({ year: 2026, page: 1, photosetId: "set-headshots" });

    expect(result.source).toBe("photoset");
    expect(result.photosetId).toBe("set-headshots");
    expect(result.photosetTitle).toBe("DevBcn 2026 - Headshots");
    expect(String(fetchMock.mock.calls[1][0])).toContain("photoset_id=set-headshots");
  });

  it("falls back to flickr.people.getPublicPhotos filtered by year when no photoset matches", async () => {
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            stat: "ok",
            photosets: {
              photoset: [{ id: "set-2025", title: { _content: "DevBcn 2025 - Day one" }, photos: 209 }],
            },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            stat: "ok",
            photos: {
              page: 1,
              pages: 1,
              total: 2,
              photo: [
                { id: "p-2026", title: "2026 Shot", datetaken: "2026-06-16 12:00:00", url_c: "https://live.staticflickr.com/65535/2026_c.jpg" },
                { id: "p-2025", title: "2025 Shot", datetaken: "2025-07-08 12:00:00", url_c: "https://live.staticflickr.com/65535/2025_c.jpg" },
              ],
            },
          }),
          { status: 200 }
        )
      );

    globalThis.fetch = fetchMock;

    const result = await listFlickrPhotosForYear({ year: 2026, page: 1 });

    expect(result.source).toBe("public_photos");
    expect(result.photosetId).toBeNull();
    expect(result.photosetTitle).toBeNull();
    expect(result.availablePhotosets).toEqual([]);
    expect(result.total).toBe(1);
    expect(result.photos.map((photo) => photo.id)).toEqual(["p-2026"]);
    expect(String(fetchMock.mock.calls[1][0])).toContain("method=flickr.people.getPublicPhotos");
  });

  it("enforces the 2,000,000-byte limit when mirroring Flickr images to Supabase Storage", async () => {
    const oversizedBuffer = Buffer.alloc(2_000_001, 1);
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(oversizedBuffer, {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      })
    );

    const supabaseStub = { storage: { from: jest.fn() } } as unknown as SupabaseClient;

    await expect(
      mirrorFlickrPhotoToStorage(supabaseStub, {
        edition: "2027",
        flickrPhotoId: "555",
        sourceUrl: "https://live.staticflickr.com/65535/555_l.jpg",
      })
    ).rejects.toThrow(/2,000,000-byte bucket limit/);
  });

  it("logs Groq Vision assessment for keep=false candidates using base64 data URI", async () => {
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(Buffer.from([0xff, 0xd8, 0xff]), {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    keep: false,
                    has_sponsor_logo_warning: true,
                    description: "Blurry booth closeup with 2026 sponsor banner.",
                    tags: ["booth", "blurry"],
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 400, completion_tokens: 50, total_tokens: 450 },
          }),
          { status: 200 }
        )
      );
    globalThis.fetch = fetchMock;

    const insertMock = jest.fn<(row: Record<string, unknown>) => Promise<{ error: null }>>(async () => ({ error: null }));
    const supabaseStub = {
      from: jest.fn(() => ({ insert: insertMock })),
    } as unknown as SupabaseClient;

    const assessment = await screenFlickrCandidate(supabaseStub, {
      mediaAssetId: "asset-1",
      previewUrl: "https://live.staticflickr.com/65535/998877_c.jpg",
      title: "Booth photo",
    });

    expect(assessment.keep).toBe(false);
    expect(assessment.has_sponsor_logo_warning).toBe(true);
    expect(String(fetchMock.mock.calls[1]?.[1]?.body)).toContain("data:image/jpeg;base64,");
    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        media_asset_id: "asset-1",
        task_type: "vision",
        provider: "groq",
        status: "success",
      })
    );
  });
  it("analyzes the same photo with OpenAI after a Groq rate limit", async () => {
    const originalKey = process.env.OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = "test-openai-key";
    const assessment = { keep: true, description: "Attendees talking between sessions", tags: ["attendees"], has_sponsor_logo_warning: false };
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: JSON.stringify(assessment) } }] }));
    globalThis.fetch = fetchMock;
    const insert = jest.fn(async (_row: Record<string, unknown>) => ({ error: null }));
    const supabase = { from: () => ({ insert }) } as unknown as SupabaseClient;

    try {
      await expect(screenFlickrCandidate(supabase, { mediaAssetId: "asset", previewUrl: "data:image/jpeg;base64,YQ==", title: "Photo" })).resolves.toEqual(
        assessment
      );
      expect(String(fetchMock.mock.calls[1]?.[0])).toBe("https://api.openai.com/v1/chat/completions");
      expect(insert).toHaveBeenNthCalledWith(1, expect.objectContaining({ provider: "groq", error_code: "HTTP_429" }));
      expect(insert).toHaveBeenNthCalledWith(2, expect.objectContaining({ provider: "openai", status: "success" }));
    } finally {
      if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = originalKey;
    }
  });

  it("logs transport failures without hiding the original error", async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockRejectedValue(new Error("network down"));
    const insert = jest.fn(async (_row: Record<string, unknown>) => ({ error: null }));
    const supabase = { from: () => ({ insert }) } as unknown as SupabaseClient;
    await expect(screenFlickrCandidate(supabase, { mediaAssetId: "failed-asset", previewUrl: "data:image/jpeg;base64,YQ==", title: "Photo" })).rejects.toThrow(
      "network down"
    );
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ status: "error", error_code: "REQUEST_FAILED" }));
  });
});
