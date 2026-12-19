/** @jest-environment node */

import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { buildCompositeMediaAssetRow, createCompositeSupabaseStub } from "@/__mocks__/social-planner-test-helpers";
import sharp from "sharp";

const mockImageFlag = jest.fn<() => Promise<"openai" | "gemini">>();

jest.mock("@/flags", () => ({
  __esModule: true,
  socialPlannerImageProvider: () => mockImageFlag(),
}));

describe("Google Drive Shared Drive & AI composite image generation", () => {
  const originalFetch = globalThis.fetch;
  const originalImageModel = process.env.OPENAI_IMAGE_MODEL;
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const encodedServiceAccount = Buffer.from(
    JSON.stringify({
      client_email: "devbcn-bot@devbcn.iam.gserviceaccount.com",
      private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    })
  ).toString("base64");

  beforeEach(() => {
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON = encodedServiceAccount;
    process.env.GDRIVE_SOCIAL_ARCHIVE_FOLDER_ID = "shared-drive-root";
    process.env.OPENAI_API_KEY = "openai-key";
    process.env.OPENAI_IMAGE_MODEL = "gpt-image-2.6-sunburst";
    process.env.GEMINI_API_KEY = "gemini-key";
    mockImageFlag.mockReset();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalImageModel === undefined) {
      delete process.env.OPENAI_IMAGE_MODEL;
    } else {
      process.env.OPENAI_IMAGE_MODEL = originalImageModel;
    }
    jest.restoreAllMocks();
  });

  it("uploads files into the edition subfolder on a Google Workspace Shared Drive", async () => {
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "drive-token" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ files: [{ id: "folder-2027" }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ files: [] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "drive-file-1", webViewLink: "https://drive.google.com/file/d/drive-file-1/view" }), { status: 200 })
      );

    globalThis.fetch = fetchMock;
    const { uploadToSharedDrive } = await import("@/lib/social-planner/gdrive");

    const result = await uploadToSharedDrive({
      edition: "2027",
      filename: "early-bird.jpg",
      contentType: "image/jpeg",
      buffer: Buffer.from("jpeg-bytes"),
    });

    expect(result).toEqual({
      fileId: "drive-file-1",
      webViewLink: "https://drive.google.com/file/d/drive-file-1/view",
    });
    expect(fetchMock.mock.calls[3][0]).toContain("supportsAllDrives=true");
  });

  it("generates an OpenAI composite JPEG <= 2MB and gracefully reports Drive failure as a warning", async () => {
    mockImageFlag.mockResolvedValue("openai");
    const samplePng = await sharp({
      create: { width: 16, height: 16, channels: 4, background: { r: 20, g: 120, b: 200, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(new Uint8Array(samplePng), { status: 200, headers: { "content-type": "image/png" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ b64_json: samplePng.toString("base64") }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response("Drive outage", { status: 503 }));

    globalThis.fetch = fetchMock;

    const insertedRow = buildCompositeMediaAssetRow();
    const supabaseStub = createCompositeSupabaseStub(insertedRow);
    const uploadedPaths: string[] = [];
    const originalStorageFrom = supabaseStub.storage.from.bind(supabaseStub.storage);
    supabaseStub.storage.from = ((bucket: string) => {
      const target = originalStorageFrom(bucket);
      return {
        ...target,
        upload: async (pathValue: string, ...rest: unknown[]) => {
          uploadedPaths.push(pathValue);
          return (target.upload as (...args: unknown[]) => Promise<{ error: null }>)(pathValue, ...rest);
        },
      };
    }) as typeof supabaseStub.storage.from;

    const { generateMilestoneComposite } = await import("@/lib/social-planner/ai-image");
    const outcome = await generateMilestoneComposite(supabaseStub, {
      edition: "2027",
      baseSourceUrl: "https://live.staticflickr.com/65535/100_c.jpg",
      milestoneSlug: "2027:cfp:start",
      headline: "CFP Open",
      datesLabel: "March 2027",
      ctaText: "Submit now",
    });

    expect(uploadedPaths).toHaveLength(1);
    expect(uploadedPaths[0]).not.toContain(":");
    expect(uploadedPaths[0]).toMatch(/^2027\/ai-composites\/2027-cfp-start-\d+\.jpg$/);
    expect(outcome.asset.assetKind).toBe("ai_composite");
    expect(outcome.asset.curationStatus).toBe("approved");
    expect(outcome.driveWarning).toContain("HTTP 503");
  });

  it("generates a Gemini composite JPEG and stores Google Drive metadata", async () => {
    mockImageFlag.mockResolvedValue("gemini");
    const samplePng = await sharp({
      create: { width: 16, height: 16, channels: 4, background: { r: 220, g: 80, b: 40, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(new Uint8Array(samplePng), { status: 200, headers: { "content-type": "image/png" } }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: samplePng.toString("base64") } }] } }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "drive-token" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ files: [{ id: "folder-2027" }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ files: [] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "drive-comp-1", webViewLink: "https://drive.google.com/file/d/drive-comp-1/view" }), { status: 200 })
      );

    globalThis.fetch = fetchMock;

    const baseRow = buildCompositeMediaAssetRow({
      id: "comp-gemini-1",
      source_ref: "2027:ticket:early-bird-1",
      storage_path: "2027/ai-composites/early-bird.jpg",
      public_url: "https://supabase.test/early-bird.jpg",
      vision_description: "Early Bird",
    });

    const supabaseStub = createCompositeSupabaseStub(baseRow, {
      gdrive_file_id: "drive-comp-1",
      gdrive_web_view_link: "https://drive.google.com/file/d/drive-comp-1/view",
    });

    const { generateMilestoneComposite } = await import("@/lib/social-planner/ai-image");
    const outcome = await generateMilestoneComposite(supabaseStub, {
      edition: "2027",
      baseSourceUrl: "https://live.staticflickr.com/65535/101_c.jpg",
      milestoneSlug: "2027:ticket:early-bird",
      headline: "Early Bird",
      datesLabel: "March 2027",
      ctaText: "Buy now",
    });

    expect(outcome.driveWarning).toBeNull();
    expect(outcome.asset.gdriveFileId).toBe("drive-comp-1");
  });

  it("omits blank headline and call to action from buildCompositionPrompt", async () => {
    const { buildCompositionPrompt } = await import("@/lib/social-planner/ai-image");

    const logoAndDatesOnly = buildCompositionPrompt({
      headline: "   ",
      datesLabel: "July 6–7, 2027 · World Trade Center, Barcelona",
      ctaText: "",
    });
    expect(logoAndDatesOnly).toContain('Dates: "July 6–7, 2027 · World Trade Center, Barcelona"');
    expect(logoAndDatesOnly).not.toContain("Headline:");
    expect(logoAndDatesOnly).not.toContain("Call to action:");
    expect(logoAndDatesOnly).toContain("render ONLY the DevBcn logo and the exact dates/venue text");

    const headlineOnly = buildCompositionPrompt({
      headline: "Early Bird",
      datesLabel: "July 6–7, 2027",
    });
    expect(headlineOnly).toContain('Headline: "Early Bird"');
    expect(headlineOnly).not.toContain("Call to action:");
    expect(headlineOnly).toContain("Do not add a call-to-action line");

    const ctaOnly = buildCompositionPrompt({
      datesLabel: "July 6–7, 2027",
      ctaText: "devbcn.com",
    });
    expect(ctaOnly).toContain('Call to action: "devbcn.com"');
    expect(ctaOnly).not.toContain("Headline:");
    expect(ctaOnly).toContain("Do not add a headline");

    const full = buildCompositionPrompt({
      headline: "Early Bird",
      datesLabel: "July 6–7, 2027",
      ctaText: "devbcn.com",
    });
    expect(full).toContain('Headline: "Early Bird"');
    expect(full).toContain('Call to action: "devbcn.com"');
    expect(full).not.toContain("Do not add");
  });
});
