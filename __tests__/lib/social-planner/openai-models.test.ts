/** @jest-environment node */

import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

import {
  DEFAULT_OPENAI_IMAGE_MODEL,
  DEFAULT_OPENAI_TEXT_MODEL,
  resetOpenAiModelCache,
  resolveOpenAiImageModel,
  resolveOpenAiTextModel,
  selectLatestOpenAiImageModel,
  selectLatestOpenAiTextModel,
} from "@/lib/social-planner/openai-models";

describe("OpenAI dynamic model discovery", () => {
  const originalFetch = globalThis.fetch;
  const originalTextModel = process.env.OPENAI_MODEL;
  const originalImageModel = process.env.OPENAI_IMAGE_MODEL;

  beforeEach(() => {
    resetOpenAiModelCache();
    delete process.env.OPENAI_MODEL;
    delete process.env.OPENAI_IMAGE_MODEL;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalTextModel === undefined) delete process.env.OPENAI_MODEL;
    else process.env.OPENAI_MODEL = originalTextModel;
    if (originalImageModel === undefined) delete process.env.OPENAI_IMAGE_MODEL;
    else process.env.OPENAI_IMAGE_MODEL = originalImageModel;
    jest.restoreAllMocks();
  });

  it("bypasses GET /v1/models when explicit pinned env vars are set", async () => {
    process.env.OPENAI_MODEL = "gpt-6.2-sol";
    process.env.OPENAI_IMAGE_MODEL = "gpt-image-2.5-flare";
    const fetchMock = jest.fn<typeof fetch>();
    globalThis.fetch = fetchMock;

    expect(await resolveOpenAiTextModel("sk-test")).toBe("gpt-6.2-sol");
    expect(await resolveOpenAiImageModel("sk-test")).toBe("gpt-image-2.5-flare");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("filters shut-down, non-chat, snapshot, and pro models and picks latest efficient text and image aliases", () => {
    const now = new Date("2026-12-18T12:00:00Z");
    const catalog = [
      { id: "gpt-4.1-mini", created: 1744000000, shutdown_date: null },
      { id: "gpt-5-mini", created: 1754500000, shutdown_date: "2026-10-23" },
      { id: "gpt-6-luna", created: 1790000000, shutdown_date: null },
      { id: "gpt-6.1-terra", created: 1792000000, shutdown_date: null },
      { id: "gpt-6.1-terra-2026-10-15", created: 1792500000, shutdown_date: null },
      { id: "gpt-6.3-pro", created: 1795000000, shutdown_date: null },
      { id: "gpt-6-luna-healthcare", created: 1795119471, shutdown_date: null },
      { id: "gpt-live-1.2", created: 1797375733, shutdown_date: null },
      { id: "gpt-audio-latest", created: 1796000000, shutdown_date: null },
      { id: "gpt-image-1", created: 1745000000, shutdown_date: "2026-10-23" },
      { id: "gpt-image-2.5-sunburst", created: 1788800000, shutdown_date: null },
      { id: "gpt-image-2.6-sunburst", created: 1793000000, shutdown_date: null },
      { id: "gpt-image-2.6-sunburst-2026-11-01", created: 1793500000, shutdown_date: null },
      { id: "gpt-image-2.7-mini", created: 1794000000, shutdown_date: null },
    ];

    expect(selectLatestOpenAiTextModel(catalog, now)).toBe("gpt-6.1-terra");
    expect(selectLatestOpenAiImageModel(catalog, now)).toBe("gpt-image-2.6-sunburst");
  });

  it("caches GET /v1/models for 6 hours when resolving auto models", async () => {
    process.env.OPENAI_MODEL = "auto";
    process.env.OPENAI_IMAGE_MODEL = "auto";

    const fetchMock = jest.fn<typeof fetch>().mockResolvedValueOnce(
      Response.json({
        object: "list",
        data: [
          { id: "gpt-6.1-terra", created: 1792000000, shutdown_date: null },
          { id: "gpt-image-2.6-sunburst", created: 1793000000, shutdown_date: null },
        ],
      })
    );
    globalThis.fetch = fetchMock;

    const baseNow = new Date("2026-12-18T12:00:00Z");
    expect(await resolveOpenAiTextModel("sk-test", baseNow)).toBe("gpt-6.1-terra");
    expect(await resolveOpenAiImageModel("sk-test", new Date(baseNow.getTime() + 60_000))).toBe("gpt-image-2.6-sunburst");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back cleanly on HTTP 500 or network error", async () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValueOnce(new Response("Upstream error", { status: 500 }));

    expect(await resolveOpenAiTextModel("sk-test")).toBe(DEFAULT_OPENAI_TEXT_MODEL);
    expect(await resolveOpenAiImageModel("sk-test")).toBe(DEFAULT_OPENAI_IMAGE_MODEL);
    expect(warnSpy).toHaveBeenCalled();
  });
});
