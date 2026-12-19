import { describe, expect, it } from "@jest/globals";

import type { ChannelSettingDto } from "@/lib/shared/social-planner-types";
import { buildCopyPrompts, buildEditionPromptContext, pickGeneralFillerAngle, sanitizeFactsForCopy } from "@/lib/social-planner/ai-copy-prompts";

const SAMPLE_CHANNELS: ChannelSettingDto[] = [
  {
    id: "c1",
    network: "linkedin",
    enabled: true,
    bufferChannelId: "buf-li",
    bufferChannelName: "DevBcn",
    channelPrompt: "Warm engineering community tone",
    maxChars: 3000,
    verifiedAt: null,
  },
];

describe("ai-copy-prompts", () => {
  it("builds authoritative 2027 edition context with theme, tracks, dates, venue, and time-aware CTAs", () => {
    const context = buildEditionPromptContext("2027", new Date("2026-12-19T12:00:00Z"));

    expect(context.theme).toBe("The Agentic Edition");
    expect(context.dates).toBe("July 6–7, 2027 · World Trade Center, Barcelona");
    expect(context.venue).toBe("World Trade Center, Barcelona");
    expect(context.tracks).toHaveLength(5);
    expect(context.website).toBe("https://www.devbcn.com/2027");
    expect(context.activeCallsToAction.some((cta) => cta.includes("CFP opens on 2027-01-01"))).toBe(true);
    expect(context.activeCallsToAction.some((cta) => cta.includes("Blind tickets (300€) open on 2027-02-01"))).toBe(true);
    expect(context.activeCallsToAction.some((cta) => cta.includes("Sponsorships are open"))).toBe(true);
  });

  it("strips Flickr IDs and literal photo descriptions for general posts and enforces conference-first rules", () => {
    const legacyFacts = {
      flickrPhotoId: "55349428958",
      compositeRef: "2027:general-123",
      mediaKind: "general_flickr",
      sceneDescription: "A mosaic mural of a character next to a wall of empty chairs is viewed through a doorway.",
      tags: ["mural", "chairs"],
    };

    expect(sanitizeFactsForCopy(legacyFacts, "general")).toEqual({});

    const { systemPrompt, userPrompt } = buildCopyPrompts({
      edition: "2027",
      postCategory: "general",
      globalSystemPrompt: "DevBcn developer voice",
      channels: SAMPLE_CHANNELS,
      factsSnapshot: legacyFacts,
      styleExamples: [],
      referenceDate: new Date("2026-12-19T12:00:00Z"),
    });

    expect(systemPrompt).toContain("NEVER describe the photo literally");
    expect(systemPrompt).toContain("NEVER mention Flickr or photo IDs");
    expect(systemPrompt).toContain("NEVER invent flickr.com URLs");
    expect(userPrompt).toContain("The Agentic Edition");
    expect(userPrompt).toContain("Editorial Angle:");
    expect(userPrompt).not.toContain("55349428958");
    expect(userPrompt).not.toContain("empty chairs");
    expect(userPrompt).not.toContain("mosaic mural");
  });

  it("preserves explicit editorialAngle and varies angles across consecutive dates and slots", () => {
    const { userPrompt } = buildCopyPrompts({
      edition: "2027",
      postCategory: "general",
      globalSystemPrompt: "DevBcn voice",
      channels: SAMPLE_CHANNELS,
      factsSnapshot: {
        editorialAngle: 'Spotlight the "Java & JVM" track at DevBcn 2027.',
        flickrPhotoId: "55349428958",
        sceneDescription: "Empty hallway chairs",
      },
      styleExamples: [],
      referenceDate: new Date("2026-12-19T12:00:00Z"),
    });

    expect(userPrompt).toContain('Editorial Angle: Spotlight the "Java & JVM" track at DevBcn 2027.');
    expect(userPrompt).not.toContain("Empty hallway chairs");

    const angles = new Set([
      pickGeneralFillerAngle("2027", "2026-12-21", 1),
      pickGeneralFillerAngle("2027", "2026-12-21", 2),
      pickGeneralFillerAngle("2027", "2026-12-22", 1),
      pickGeneralFillerAngle("2027", "2026-12-22", 2),
    ]);
    expect(angles.size).toBeGreaterThan(1);
  });

  it("strips internal IDs for non-general posts while preserving authoritative milestone facts", () => {
    const sanitized = sanitizeFactsForCopy(
      {
        sponsorId: "sp-1",
        sponsorName: "Acme Corp",
        fallbackFlickrUsed: true,
        sessionId: "sess-1",
        talkTitle: "Shipping Fast",
      },
      "sponsor"
    );

    expect(sanitized).toEqual({
      sponsorName: "Acme Corp",
      talkTitle: "Shipping Fast",
    });
  });
});
