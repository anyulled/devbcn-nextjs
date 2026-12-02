import { describe, expect, it } from "@jest/globals";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { edition2027 } from "@/config/editions/2027";
import { TRAVEL_VENUE_ADDRESS, TRAVEL_VENUE_WEBSITE, travelNeighbourhoods, travelTransportLines } from "@/config/travel/travel2027";

const loadPage = () => import("@/app/2027/travel/page");

describe("2027 travel page", () => {
  it("describes the edition without leaking objects into the metadata", async () => {
    const { metadata } = await loadPage();

    expect(metadata.title).toBe("Travel - DevBcn 2027");
    expect(metadata.description).toContain(edition2027.theme);
    expect(metadata.description).toContain("6-7 July 2027");
    expect(metadata.description).toContain(edition2027.venue.name);
    expect(metadata.description).not.toContain("[object Object]");
  });

  it("shows the venue address, transport lines, and nearby neighbourhoods", async () => {
    const { default: TravelPage } = await loadPage();
    render(<TravelPage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Find your way to the waterfront.");
    expect(screen.getAllByText(TRAVEL_VENUE_ADDRESS).length).toBeGreaterThan(0);

    const transportRegion = screen.getByRole("region", { name: "Four ways to the waterfront" });
    travelTransportLines.forEach(({ code, title, detail }) => {
      expect(within(transportRegion).getByText(code)).toBeInTheDocument();
      expect(within(transportRegion).getByRole("heading", { level: 3, name: title })).toBeInTheDocument();
      expect(within(transportRegion).getByText(detail)).toBeInTheDocument();
    });

    const stayRegion = screen.getByRole("region", { name: "Inside the venue and nearby" });
    travelNeighbourhoods.forEach(({ name }) => {
      expect(within(stayRegion).getByRole("heading", { level: 4, name })).toBeInTheDocument();
    });

    expect(screen.getByRole("link", { name: /Visit WTC Barcelona/i })).toHaveAttribute("href", TRAVEL_VENUE_WEBSITE);
    expect(screen.getByRole("link", { name: /See ticket prices/i })).toHaveAttribute("href", "/2027/pricing-plan");
    expect(screen.getByRole("link", { name: /Convince your boss/i })).toHaveAttribute("href", "/2027/convince-your-boss");
    expect(screen.getByRole("link", { name: /Back to DevBcn 2027/i })).toHaveAttribute("href", "/2027");
  });

  it("loads the Google Maps iframe only after the visitor clicks to load it", async () => {
    const { default: TravelPage } = await loadPage();
    const { container } = render(<TravelPage />);

    expect(container.querySelector("iframe")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /load interactive map/i }));

    const iframe = container.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe).toHaveAttribute("src", edition2027.venue.mapUrl);
    expect(iframe).toHaveAttribute("title", expect.stringContaining(edition2027.venue.name));
  });
});

describe("shared travel route", () => {
  it("pre-renders only archived editions because 2027 has its own route", async () => {
    const { generateStaticParams } = await import("@/app/[year]/travel/page");
    const params = await generateStaticParams();

    expect(params).not.toContainEqual({ year: "2027" });
    expect(params.length).toBeGreaterThan(0);
  });
});
