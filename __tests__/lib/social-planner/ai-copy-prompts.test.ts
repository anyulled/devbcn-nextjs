import { describe, expect, it } from "@jest/globals";

import type { ChannelSettingDto } from "@/lib/shared/social-planner-types";
import {
  buildCopyPrompts,
  buildEditionPromptContext,
  pickGeneralEditorialTheme,
  pickGeneralFillerContent,
  pickGeneralFillerAngle,
  sanitizeFactsForCopy,
} from "@/lib/social-planner/ai-copy-prompts";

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
  it("assigns a stable editorial theme from the filler slot date and index", () => {
    expect(pickGeneralEditorialTheme("2027", "2027-01-04", 1)).toBe(pickGeneralEditorialTheme("2027", "2027-01-04", 1));
    expect(new Set(["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"].map((date) => pickGeneralEditorialTheme("2027", date, 1))).size).toBe(
      5
    );
    expect(pickGeneralFillerContent("2027", "2027-01-04", 1).editorialTheme).toBe(pickGeneralEditorialTheme("2027", "2027-01-04", 1));
  });

  it("builds authoritative 2027 edition context with theme, tracks, dates, venue, and time-aware CTAs", () => {
    const context = buildEditionPromptContext("2027", new Date("2026-12-19T12:00:00Z"));

    expect(context.theme).toBe("The Agentic Edition");
    expect(context.editionHashtag).toBe("#devbcn27");
    expect(context.primaryLink).toBe("https://www.devbcn.com");
    expect(context.dates).toBe("July 6–7, 2027 · World Trade Center, Barcelona");
    expect(context.venue).toBe("World Trade Center, Barcelona");
    expect(context.tracks).toHaveLength(6);
    expect(context.tracks).toContain("AI Engineering");
    expect(context.tracks).toContain("AI Product Building");
    expect(context.sessionFormats).toEqual(["50-minute talks", "20-minute lightning talks"]);
    expect(context.pastAttendance).toContain("800–1000+");
    expect(context.website).toBe("https://www.devbcn.com/2027");
    expect(context.activeCallsToAction.some((cta) => cta.includes("CFP opens on 2027-01-01"))).toBe(true);
    expect(context.activeCallsToAction.some((cta) => cta.includes("Blind tickets open on 2027-02-01"))).toBe(true);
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

    expect(systemPrompt).toContain("casual, friendly, enthusiastic");
    expect(systemPrompt).toContain("#devbcn27");
    expect(systemPrompt).toContain("NEVER include any URLs or links in Instagram copy");
    expect(systemPrompt).toContain("Unicode Sans Bold");
    expect(systemPrompt).toContain("NEVER apply Unicode styling inside #hashtags, @handles, or URLs");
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
        editorialTheme: "devbcn_difference",
        editorialAngle: 'Spotlight the "Java & JVM" track at DevBcn 2027.',
        flickrPhotoId: "55349428958",
        sceneDescription: "Empty hallway chairs",
      },
      styleExamples: [],
      referenceDate: new Date("2026-12-19T12:00:00Z"),
    });

    expect(userPrompt).toContain('Editorial Angle: Spotlight the "Java & JVM" track at DevBcn 2027.');
    expect(userPrompt).toContain("Editorial Theme: devbcn_difference. Describe DevBcn positively as a developer-focused Barcelona conference");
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

  it("adds speaker bio and session format priority rules for speaker posts", () => {
    const { systemPrompt, userPrompt } = buildCopyPrompts({
      edition: "2027",
      postCategory: "speaker",
      globalSystemPrompt: "DevBcn voice",
      channels: [
        ...SAMPLE_CHANNELS,
        {
          id: "c-ig",
          network: "instagram",
          enabled: true,
          bufferChannelId: "buf-ig",
          bufferChannelName: "devbcn.conf",
          channelPrompt: "Visual community caption",
          maxChars: 2200,
          verifiedAt: null,
        },
      ],
      factsSnapshot: {
        talkTitle: "Agentic Systems",
        talkAbstract: "Hands-on lessons from production.",
        speakerNames: ["Ada Lovelace"],
        speakerBios: ["Principal Engineer building compilers."],
        sessionFormat: "50-minute talk",
      },
      styleExamples: [],
      referenceDate: new Date("2026-12-19T12:00:00Z"),
    });

    expect(systemPrompt).toContain("On LinkedIn and Instagram, include a brief highlight from the speaker's bio");
    expect(systemPrompt).toContain("On Twitter/X and Bluesky, prioritize the talk title, format/takeaway, and handle over the speaker's bio");
    expect(userPrompt).toContain("[NO URLs/links]");
    expect(userPrompt).toContain("50-minute talk");
  });
});
