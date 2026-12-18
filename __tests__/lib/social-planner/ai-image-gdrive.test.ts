/** @jest-environment node */

import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";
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

    const insertedRow = {
      id: "comp-1",
      edition: "2027",
      asset_kind: "ai_composite",
      source_ref: "2027:cfp:start-1",
      variant: "ai_composite",
      curation_status: "approved",
      storage_status: "active",
      storage_path: "2027/ai-composites/2027:cfp:start-1.jpg",
      public_url: "https://supabase.test/storage/v1/object/public/social_media_assets/2027/ai-composites/test.jpg",
      remote_preview_url: null,
      vision_description: "CFP Open — March 2027 (Submit now)",
      vision_tags: [],
      has_sponsor_logo_warning: false,
      buffer_asset_id: null,
      last_used_at: null,
      usage_count: 0,
      gdrive_file_id: null,
      gdrive_web_view_link: null,
      archived_at: null,
      expired_at: null,
      created_at: "2026-12-18T10:00:00Z",
    };

    const supabaseStub = {
      storage: {
        from: () => ({
          upload: async () => ({ error: null }),
          getPublicUrl: (pathValue: string) => ({ data: { publicUrl: `https://supabase.test/${pathValue}` } }),
        }),
      },
      from: (table: string) => {
        if (table === "social_media_assets") {
          return {
            insert: () => ({ select: () => ({ single: async () => ({ data: insertedRow, error: null }) }) }),
          };
        }

        return {
          insert: async () => ({ error: null }),
        };
      },
    } as unknown as SupabaseClient;

    const { generateMilestoneComposite } = await import("@/lib/social-planner/ai-image");
    const outcome = await generateMilestoneComposite(supabaseStub, {
      edition: "2027",
      baseSourceUrl: "https://live.staticflickr.com/65535/100_c.jpg",
      milestoneSlug: "2027:cfp:start",
      headline: "CFP Open",
      datesLabel: "March 2027",
      ctaText: "Submit now",
    });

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

    const baseRow = {
      id: "comp-gemini-1",
      edition: "2027",
      asset_kind: "ai_composite",
      source_ref: "2027:ticket:early-bird-1",
      variant: "ai_composite",
      curation_status: "approved",
      storage_status: "active",
      storage_path: "2027/ai-composites/early-bird.jpg",
      public_url: "https://supabase.test/early-bird.jpg",
      remote_preview_url: null,
      vision_description: "Early Bird",
      vision_tags: [],
      has_sponsor_logo_warning: false,
      buffer_asset_id: null,
      last_used_at: null,
      usage_count: 0,
      gdrive_file_id: null,
      gdrive_web_view_link: null,
      archived_at: null,
      expired_at: null,
      created_at: "2026-12-18T10:00:00Z",
    };

    const supabaseStub = {
      storage: {
        from: () => ({
          upload: async () => ({ error: null }),
          getPublicUrl: (pathValue: string) => ({ data: { publicUrl: `https://supabase.test/${pathValue}` } }),
        }),
      },
      from: (table: string) => {
        if (table === "social_media_assets") {
          return {
            insert: () => ({ select: () => ({ single: async () => ({ data: baseRow, error: null }) }) }),
            update: () => ({
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: { ...baseRow, gdrive_file_id: "drive-comp-1", gdrive_web_view_link: "https://drive.google.com/file/d/drive-comp-1/view" },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }

        return {
          insert: async () => ({ error: null }),
        };
      },
    } as unknown as SupabaseClient;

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
});
