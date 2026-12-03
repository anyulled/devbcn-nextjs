import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { sponsorshipPackageGroups, sponsorshipTiers } from "@/config/sponsorship/sponsorship2027";
import type { Sponsor } from "@/config/editions/types";

const trackSponsorshipClick = jest.fn();
const mockPastSponsors: Sponsor[] = [
  { name: "GFT", website: "https://www.gft.com/es/es/", image: "/assets/img/all-images/sponsors/GFT.jpg" },
  { name: "AWS", website: "https://aws.amazon.com/", image: "https://fukvfjejcwkjuxahpbxx.supabase.co/storage/v1/object/public/sponsor_logos/aws.svg" },
];
const mockGetPastFeaturedSponsors = jest.fn<() => Promise<Sponsor[]>>();

jest.mock("@/lib/supabase/public-queries", () => ({
  __esModule: true,
  getPastFeaturedSponsors: () => mockGetPastFeaturedSponsors(),
}));

jest.mock("@/lib/shared/analytics", () => ({
  trackSponsorshipClick: (...args: unknown[]) => trackSponsorshipClick(...args),
}));

const loadPage = () => import("@/app/2027/sponsorship/page");

describe("2027 sponsorship page", () => {
  beforeEach(() => {
    mockGetPastFeaturedSponsors.mockResolvedValue(mockPastSponsors);
  });

  it("describes the edition without leaking objects into the metadata", async () => {
    const { metadata } = await loadPage();
    expect(metadata.description).toContain("World Trade Center, Barcelona");
    expect(metadata.description).not.toContain("[object Object]");
  });

  it("leads with the audience and both ways to get in touch", async () => {
    const { default: SponsorshipPage } = await loadPage();
    render(await SponsorshipPage());

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Put your team in front of 600+ developers.");
    const hero = screen.getByRole("region", { name: /put your team/i });
    expect(within(hero).getByRole("link", { name: /request the 2027 brochure/i })).toHaveAttribute(
      "href",
      expect.stringMatching(/^mailto:sponsors@devbcn\.com\?subject=DevBcn%202027%20sponsorship%20brochure$/)
    );
    expect(within(hero).getByRole("link", { name: /talk to the team/i })).toHaveAttribute("href", expect.stringMatching(/^mailto:sponsors@devbcn\.com/));
  });

  it("tracks where sponsorship contact clicks come from", async () => {
    const { default: SponsorshipPage } = await loadPage();
    render(await SponsorshipPage());
    const hero = screen.getByRole("region", { name: /put your team/i });

    fireEvent.click(within(hero).getByRole("link", { name: /talk to the team/i }));

    expect(trackSponsorshipClick).toHaveBeenCalledWith("hero_contact", "2027");
  });

  it("compares every package level with readable values for screen readers", async () => {
    const { default: SponsorshipPage } = await loadPage();
    render(await SponsorshipPage());
    const table = screen.getByRole("table");

    const headers = within(table)
      .getAllByRole("columnheader")
      .map((header) => header.textContent ?? "");
    sponsorshipTiers.forEach((tier) => {
      expect(headers.some((header) => header.startsWith(tier))).toBe(true);
    });
    sponsorshipPackageGroups.forEach(({ name, rows }) => {
      expect(within(table).getByText(name)).toBeInTheDocument();
      rows.forEach(({ feature }) => expect(within(table).getByText(feature)).toBeInTheDocument());
    });
    expect(within(table).getAllByText("Included").length).toBeGreaterThan(0);
    expect(within(table).getAllByText("Not included").length).toBeGreaterThan(0);
  });

  it("never shows sponsorship prices", async () => {
    const { default: SponsorshipPage } = await loadPage();
    const { container } = render(await SponsorshipPage());

    expect(container.textContent).not.toMatch(/€|\bEUR\b|\d+(?:[.,]\d+)?\s?K\b|price:/i);
  });

  it("renders the static past sponsor wall instead of an autoplaying slider", async () => {
    const { default: SponsorshipPage } = await loadPage();
    const { container } = render(await SponsorshipPage());

    const sponsorList = screen.getByRole("list", { name: "Past sponsors" });
    expect(sponsorList.querySelectorAll("li").length).toBeGreaterThan(0);
    expect(sponsorList.querySelectorAll("a")).toHaveLength(0);
    expect(screen.getByAltText("AWS")).toBeInTheDocument();
    expect(container.querySelector(".swiper")).not.toBeInTheDocument();
  });

  it("loads the YouTube player only after the visitor asks to watch", async () => {
    const { default: SponsorshipPage } = await loadPage();
    const { container } = render(await SponsorshipPage());

    expect(container.querySelector("iframe")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /play video/i }));
    expect(container.querySelector("iframe")).toHaveAttribute("src", expect.stringContaining("youtube-nocookie.com/embed/"));
  });
});
