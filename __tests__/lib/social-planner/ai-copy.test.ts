/** @jest-environment node */

import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { ChannelSettingDto } from "@/lib/shared/social-planner-types";

const mockFallbackFlag = jest.fn<() => Promise<"openai" | "gemini">>();

jest.mock("@/flags", () => ({
  __esModule: true,
  socialPlannerFallbackAiProvider: () => mockFallbackFlag(),
}));

const CHANNELS: ChannelSettingDto[] = [
  {
    id: "c1",
    network: "twitter",
    enabled: true,
    bufferChannelId: "buf-tw",
    bufferChannelName: "@dev_bcn",
    channelPrompt: "Short",
    maxChars: 60,
    verifiedAt: null,
  },
  {
    id: "c2",
    network: "linkedin",
    enabled: true,
    bufferChannelId: "buf-li",
    bufferChannelName: "DevBcn",
    channelPrompt: "Pro",
    maxChars: 300,
    verifiedAt: null,
  },
];

describe("AI copy generation and failover", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.GROQ_API_KEY = "groq-key";
    process.env.OPENAI_API_KEY = "openai-key";
    process.env.GEMINI_API_KEY = "gemini-key";
    mockFallbackFlag.mockReset().mockResolvedValue("openai");
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("generates channel copy via Groq in 1 JSON call and truncates over-limit copy at word boundary", async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  twitter: "Early Bird tickets are open now for DevBcn 2027 in Barcelona with great engineering talks!",
                  linkedin: "Join engineers in Barcelona for DevBcn 2027.",
                }),
              },
            },
          ],
          usage: { prompt_tokens: 200, completion_tokens: 60, total_tokens: 260 },
        }),
        { status: 200 }
      )
    );

    const supabaseStub = {
      from: () => ({
        insert: () => ({
          select: () => ({
            returns: async () => ({ data: [{ id: "log-tw" }, { id: "log-li" }], error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const { generateChannelCopy } = await import("@/lib/social-planner/ai-copy");
    const result = await generateChannelCopy(supabaseStub, {
      edition: "2027",
      postCategory: "ticket",
      globalSystemPrompt: "DevBcn voice",
      channels: CHANNELS,
      factsSnapshot: { categoryName: "Early Bird" },
      styleExamples: [],
    });

    expect(result.provider).toBe("groq");
    expect((result.copies.get("twitter") ?? "").length).toBeLessThanOrEqual(60);
    expect(result.copies.get("twitter")).toMatch(/…$/);
    expect(result.logIds.get("twitter")).toBe("log-tw");
  });

  it("preserves CTA URLs and avoids splitting UTF-16 surrogate pairs when truncating", async () => {
    const { truncateAtBoundary } = await import("@/lib/social-planner/ai-copy");
    const emojiText = "🚀".repeat(30);
    const truncatedEmoji = truncateAtBoundary(emojiText, 20);
    expect(Array.from(truncatedEmoji).length).toBeLessThanOrEqual(20);
    expect(Buffer.from(truncatedEmoji, "utf8").toString("utf8")).toBe(truncatedEmoji);

    const withUrl = "Join hundreds of developers in Barcelona for amazing sessions and workshops! https://www.devbcn.com/2027";
    const truncatedUrl = truncateAtBoundary(withUrl, 60);
    expect(truncatedUrl).toContain("https://www.devbcn.com/2027");
    expect(truncatedUrl.length).toBeLessThanOrEqual(60);
  });

  it("fails over from Groq to Gemini when flagged, then to deterministic template when both fail", async () => {
    mockFallbackFlag.mockResolvedValue("gemini");
    globalThis.fetch = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("Groq 503", { status: 503 }))
      .mockResolvedValueOnce(new Response("Gemini 500", { status: 500 }));

    const insertMock = jest.fn(() => ({
      select: () => ({
        returns: async () => ({ data: [{ id: "log-fb-1" }, { id: "log-fb-2" }], error: null }),
      }),
    }));
    const updateEqMock = jest.fn<(column: string, value: string) => Promise<{ error: null }>>(async () => ({ error: null }));

    const supabaseStub = {
      from: () => ({
        insert: insertMock,
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({
                is: () => ({
                  neq: () => ({
                    order: () => ({
                      limit: () => ({
                        maybeSingle: async () => ({ data: { id: "old-log-1" } }),
                      }),
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
        update: () => ({ eq: updateEqMock }),
      }),
    } as unknown as SupabaseClient;

    const { generateChannelCopy, linkSupersededCopyLog } = await import("@/lib/social-planner/ai-copy");
    const result = await generateChannelCopy(supabaseStub, {
      edition: "2027",
      postCategory: "cfp",
      globalSystemPrompt: "DevBcn voice",
      channels: [
        ...CHANNELS,
        {
          id: "c3",
          network: "instagram",
          enabled: true,
          bufferChannelId: "buf-ig",
          bufferChannelName: "devbcn.conf",
          channelPrompt: "Visual caption",
          maxChars: 2200,
          verifiedAt: null,
        },
      ],
      factsSnapshot: { cfpEndDate: "2027-03-01", cfpLink: "https://sessionize.com/devbcn" },
      styleExamples: [],
    });

    expect(result.provider).toBe("fallback");
    expect(result.copies.get("linkedin")).toContain("2027-03-01");
    expect(result.copies.get("linkedin")).toContain("#devbcn27");
    expect(result.copies.get("linkedin")).toContain("https://sessionize.com/devbcn");
    expect(result.copies.get("instagram")).toContain("#devbcn27");
    expect(result.copies.get("instagram")).not.toMatch(/https?:\/\//);

    await linkSupersededCopyLog(supabaseStub, "post-1", "new-log-9");
    expect(updateEqMock).toHaveBeenCalledWith("id", "old-log-1");
  });
});
