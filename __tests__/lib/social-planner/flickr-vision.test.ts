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

  it("queries flickr.photos.search with configured year and falls back to photosets when empty", async () => {
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ stat: "ok", photos: { page: 1, pages: 0, total: 0, photo: [] } }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            stat: "ok",
            photosets: { photoset: [{ id: "set-2026", title: { _content: "DevBcn 2026 Keynotes" } }] },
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
              pages: 1,
              total: 1,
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
    expect(result.photosetTitle).toBe("DevBcn 2026 Keynotes");
    expect(result.photos).toHaveLength(1);
    expect(result.photos[0].previewUrl).toBe("https://live.staticflickr.com/65535/998877_c.jpg");
    expect(fetchMock.mock.calls[0][0]).toContain("min_taken_date=2026-01-01");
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

  it("logs Groq Vision assessment for keep=false candidates", async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValueOnce(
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
    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        media_asset_id: "asset-1",
        task_type: "vision",
        provider: "groq",
        status: "success",
      })
    );
  });
});
