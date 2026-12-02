import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import "@testing-library/jest-dom";
import "@testing-library/jest-dom/jest-globals";
import { render, screen } from "@testing-library/react";

// Mock client component
jest.mock("@/app/[year]/sponsorship/SponsorshipClient", () => ({
  __esModule: true,
  default: ({ year }: { year: string }) => <div data-testid="sponsorship-client">Sponsorship Client {year}</div>,
}));

// Mock config
jest.mock("@/config/editions", () => ({
  __esModule: true,
  getEditionConfig: jest.fn(() => ({
    event: { startDay: new Date("2025-07-10"), endDay: new Date("2025-07-11") },
    venue: { name: "Test Venue", mapUrl: "" },
    tickets: { url: "http://test.com" },
  })),
  formatEventDateRange: jest.fn(() => "July 10-11, 2025"),
  getArchivedEditions: jest.fn(() => ["2025"]),
}));

describe("Sponsorship Page", () => {
  const params = Promise.resolve({ year: "2025" });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders sponsorship client", async () => {
    const SponsorshipPage = (await import("@/app/[year]/sponsorship/page")).default;
    const result = await SponsorshipPage({ params });
    render(result);

    expect(screen.getByTestId("sponsorship-client")).toHaveTextContent("Sponsorship Client 2025");
  });

  it("generates correct metadata", async () => {
    const { generateMetadata } = await import("@/app/[year]/sponsorship/page");
    const metadata = await generateMetadata({ params });
    expect(metadata.title).toBe("Sponsorship - DevBcn 2025");
    expect(metadata.description).toContain("at Test Venue.");
    expect(metadata.description).not.toContain("[object Object]");
  });

  it("generates static params", async () => {
    const { generateStaticParams } = await import("@/app/[year]/sponsorship/page");
    const staticParams = await generateStaticParams();
    expect(staticParams).toEqual([{ year: "2025" }]);
  });
});
