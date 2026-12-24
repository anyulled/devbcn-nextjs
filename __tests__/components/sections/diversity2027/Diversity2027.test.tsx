import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { DIVERSITY_SPONSOR_HREF, diversityProcessSteps } from "@/config/diversity/diversity2027";
import { edition2027 } from "@/config/editions/2027";

const trackSponsorshipClick = jest.fn();
const trackEvent = jest.fn();

jest.mock("@/lib/shared/analytics", () => ({
  trackSponsorshipClick: (...args: unknown[]) => trackSponsorshipClick(...args),
  trackEvent: (...args: unknown[]) => trackEvent(...args),
}));

const loadPage = () => import("@/app/2027/diversity/page");

describe("2027 diversity page", () => {
  it("describes the edition without leaking objects into the metadata", async () => {
    const { metadata } = await loadPage();

    expect(metadata.title).toBe("Diversity Sponsorship - DevBcn 2027");
    expect(metadata.description).toContain(edition2027.theme);
    expect(metadata.description).toContain("6-7 July 2027");
    expect(metadata.description).toContain(edition2027.venue.name);
    expect(metadata.description).not.toContain("[object Object]");
  });

  it("renders the values story, process steps, terms links, and avoids broken TBD application links", async () => {
    const { default: DiversityPage } = await loadPage();
    const { container } = render(<DiversityPage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("A conference for everyone in tech.");
    expect(screen.getByText(/understanding, respecting, valuing and promoting differences/i)).toBeInTheDocument();

    diversityProcessSteps.forEach(({ title }) => {
      expect(screen.getByRole("heading", { level: 3, name: title })).toBeInTheDocument();
    });

    expect(container.querySelector('a[href="TBD"]')).toBeNull();
    expect(screen.getByText("The 2027 application form will open soon.")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Code of Conduct" })).toHaveAttribute("href", "/code-of-conduct");
    expect(screen.getByRole("link", { name: "terms and conditions" })).toHaveAttribute("href", "/conditions");
    expect(screen.getAllByRole("link", { name: /Explore sponsorship/i })[0]).toHaveAttribute("href", "/2027/sponsorship");
    expect(screen.getByRole("link", { name: /Back to DevBcn 2027/i })).toHaveAttribute("href", "/2027");
  });

  it("tracks diversity sponsorship CTA clicks", async () => {
    const { default: DiversityPage } = await loadPage();
    render(<DiversityPage />);

    const hero = screen.getByRole("region", { name: /a conference for everyone in tech/i });
    const sponsorLink = within(hero).getByRole("link", { name: /sponsor diversity tickets/i });

    expect(sponsorLink).toHaveAttribute("href", DIVERSITY_SPONSOR_HREF);
    expect(sponsorLink).toHaveAttribute("href", expect.stringMatching(/^mailto:sponsors@devbcn\.com\?/));
    fireEvent.click(sponsorLink);
    expect(trackSponsorshipClick).toHaveBeenCalledWith("diversity_hero_sponsor", "2027");
  });
});

describe("shared diversity route", () => {
  it("pre-renders only archived editions because 2027 has its own route", async () => {
    const { generateStaticParams } = await import("@/app/[year]/diversity/page");
    const params = await generateStaticParams();

    expect(params).not.toContainEqual({ year: "2027" });
    expect(params.length).toBeGreaterThan(0);
  });
});
