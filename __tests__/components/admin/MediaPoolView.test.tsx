/**
 * @jest-environment jsdom
 */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import "@testing-library/jest-dom/jest-globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { ActionResult, FlickrGalleryPage, MediaAssetDto } from "@/lib/shared/social-planner-types";

const mockListGallery = jest.fn<(input: unknown) => Promise<ActionResult<FlickrGalleryPage>>>();
const mockImportScreen = jest.fn<(input: unknown) => Promise<ActionResult<MediaAssetDto[]>>>();
const mockCurateMedia = jest.fn<(input: unknown) => Promise<ActionResult<MediaAssetDto>>>();
const mockGenerateComposite = jest.fn<(input: unknown) => Promise<ActionResult<{ asset: MediaAssetDto; driveWarning: string | null }>>>();

jest.mock("@/lib/social-planner/actions/media", () => ({
  __esModule: true,
  listFlickrGalleryAction: (input: unknown) => mockListGallery(input),
  importAndScreenFlickrAction: (input: unknown) => mockImportScreen(input),
  getAnalyzedFlickrPhotoIdsAction: jest.fn(async () => ({ ok: true, value: [] })),
  curateMediaAction: (input: unknown) => mockCurateMedia(input),
  generateCompositeImageAction: (input: unknown) => mockGenerateComposite(input),
}));

const ACTIVE_FLICKR: MediaAssetDto = {
  id: "asset-flickr-1",
  edition: "2027",
  assetKind: "general_flickr",
  sourceRef: "flickr-100",
  variant: "flickr",
  curationStatus: "approved",
  storageStatus: "active",
  storagePath: "2027/flickr/flickr-100.jpg",
  publicUrl: "https://supabase.test/flickr-100.jpg",
  remotePreviewUrl: "https://live.staticflickr.com/65535/100_c.jpg",
  visionDescription: "Packed keynote room",
  visionTags: ["keynote"],
  hasSponsorLogoWarning: true,
  bufferAssetId: null,
  lastUsedAt: null,
  usageCount: 0,
  gdriveFileId: null,
  gdriveWebViewLink: null,
  archivedAt: null,
  expiredAt: null,
  createdAt: "2026-12-18T10:00:00Z",
};

describe("MediaPoolView", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("loads Flickr gallery candidates and screens selected photos with Groq Vision", async () => {
    mockListGallery.mockImplementation(async (input) => {
      const req = input as { year?: number; page?: number; perPage?: number; photosetId?: string };
      return {
        ok: true,
        value: {
          year: req.year ?? 2026,
          page: req.page ?? 1,
          pages: 2,
          total: 100,
          perPage: req.perPage ?? 50,
          source: "photoset",
          photosetId: req.photosetId ?? "set-day1",
          photosetTitle: req.photosetId === "set-sponsors" ? "DevBcn 2026 - Sponsors" : "DevBcn 2026 - Day one",
          availablePhotosets: [
            { id: "set-day1", title: "DevBcn 2026 - Day one", photoCount: 3112 },
            { id: "set-sponsors", title: "DevBcn 2026 - Sponsors", photoCount: 345 },
          ],
          photos: [
            { id: "777", title: "Track Room", dateTaken: "2026-06-16", previewUrl: "https://live.staticflickr.com/65535/777_c.jpg", tags: [], description: "" },
          ],
        },
      };
    });
    mockImportScreen.mockResolvedValue({ ok: true, value: [ACTIVE_FLICKR], message: "Screened 1 photo(s) with Groq Vision." });

    const onToast = jest.fn();
    const onMutated = jest.fn();
    const { MediaPoolView } = await import("@/components/admin/social-planner/MediaPoolView");

    render(
      <MediaPoolView
        edition="2027"
        defaultFlickrYear={2026}
        imageProvider="openai"
        mediaAssets={[
          ACTIVE_FLICKR,
          { ...ACTIVE_FLICKR, id: "remote-flickr", storageStatus: "remote_only", sponsorLogoName: "AWS", sponsorLogoLocation: "red staff shirt" },
        ]}
        onToast={onToast}
        onMutated={onMutated}
      />
    );

    expect(screen.getByText(/model couldn’t identify it/)).toBeInTheDocument();
    expect(screen.getByText(/Possible AWS logo.*red staff shirt/)).toBeInTheDocument();
    expect(screen.getByText("Flickr only")).toBeInTheDocument();
    expect(screen.getByText(/Approving copies the photo to DevBcn storage/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /load flickr gallery/i }));
    await waitFor(() => {
      expect(screen.getByText("Track Room")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Flickr Album"), { target: { value: "set-sponsors" } });
    await waitFor(() => {
      expect(mockListGallery).toHaveBeenLastCalledWith({ year: 2026, page: 1, perPage: 50, photosetId: "set-sponsors" });
      expect(screen.getByRole("button", { name: "Last page" })).not.toBeDisabled();
    });

    fireEvent.click(screen.getByRole("button", { name: "Last page" }));
    await waitFor(() => {
      expect(mockListGallery).toHaveBeenLastCalledWith({ year: 2026, page: 2, perPage: 50, photosetId: "set-sponsors" });
      expect(screen.getByLabelText("Items per page")).not.toBeDisabled();
    });

    fireEvent.change(screen.getByLabelText("Items per page"), { target: { value: "100" } });
    await waitFor(() => {
      expect(mockListGallery).toHaveBeenLastCalledWith({ year: 2026, page: 1, perPage: 100, photosetId: "set-sponsors" });
      expect(screen.getByLabelText("Items per page")).not.toBeDisabled();
    });

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /screen selected \(1\/5\)/i }));

    await waitFor(() => {
      expect(mockImportScreen).toHaveBeenCalledTimes(1);
      expect(onToast).toHaveBeenCalledWith("Screened 1 photo(s) with Groq Vision.");
      expect(onMutated).toHaveBeenCalledTimes(1);
    });
  });

  it("submits AI composite generation using the Target Milestone dropdown instead of a raw key input", async () => {
    mockGenerateComposite.mockResolvedValue({
      ok: true,
      value: { asset: ACTIVE_FLICKR, driveWarning: null },
      message: "AI composite saved and backed up to Google Drive.",
    });

    const onToast = jest.fn();
    const onMutated = jest.fn();
    const { MediaPoolView } = await import("@/components/admin/social-planner/MediaPoolView");

    render(
      <MediaPoolView edition="2027" defaultFlickrYear={2026} imageProvider="gemini" mediaAssets={[ACTIVE_FLICKR]} onToast={onToast} onMutated={onMutated} />
    );

    expect(screen.queryByLabelText(/milestone key/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /dates & location/i })).not.toBeInTheDocument();
    expect(screen.getByText("July 6–7, 2027 · World Trade Center, Barcelona")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Target Milestone"), { target: { value: "2027:ticket:early-bird:launch" } });
    fireEvent.click(screen.getByRole("button", { name: /generate ai composite/i }));

    await waitFor(() => {
      expect(mockGenerateComposite).toHaveBeenCalledWith({
        edition: "2027",
        baseAssetId: "asset-flickr-1",
        milestoneSlug: "2027:ticket:early-bird:launch",
        headline: "DevBcn 2027 Early Bird Tickets",
        ctaText: "Get your ticket at devbcn.com",
      });
      expect(onToast).toHaveBeenCalledWith("AI composite saved and backed up to Google Drive.");
      expect(onMutated).toHaveBeenCalledTimes(1);
    });
  });

  it("submits General / Filler AI composite with blank headline and call to action", async () => {
    mockGenerateComposite.mockResolvedValue({
      ok: true,
      value: { asset: ACTIVE_FLICKR, driveWarning: null },
      message: "AI composite saved and backed up to Google Drive.",
    });

    const onToast = jest.fn();
    const onMutated = jest.fn();
    const { MediaPoolView } = await import("@/components/admin/social-planner/MediaPoolView");

    render(
      <MediaPoolView edition="2027" defaultFlickrYear={2026} imageProvider="openai" mediaAssets={[ACTIVE_FLICKR]} onToast={onToast} onMutated={onMutated} />
    );

    const milestoneSelect = screen.getByLabelText("Target Milestone");
    expect(milestoneSelect).toHaveValue("2027:general");
    expect(screen.getByLabelText(/headline/i)).not.toBeRequired();
    expect(screen.getByLabelText(/call to action/i)).not.toBeRequired();

    fireEvent.click(screen.getByRole("button", { name: /generate ai composite/i }));

    await waitFor(() => {
      expect(mockGenerateComposite).toHaveBeenCalledWith({
        edition: "2027",
        baseAssetId: "asset-flickr-1",
        milestoneSlug: "2027:general",
        headline: "",
        ctaText: "",
      });
      expect(onToast).toHaveBeenCalledWith("AI composite saved and backed up to Google Drive.");
      expect(onMutated).toHaveBeenCalledTimes(1);
    });
  });
});
