import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { getTicketSaleWindow } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";

const trackTicketClick = jest.fn();

jest.mock("@/lib/shared/analytics", () => ({
  trackTicketClick: (...args: unknown[]) => trackTicketClick(...args),
}));

const loadPage = () => import("@/app/2027/pricing-plan/page");
const { categories } = edition2027.tickets;
const { startDate, endDate } = getTicketSaleWindow(edition2027);

async function renderPage() {
  const { default: PricingPlanPage } = await loadPage();
  render(<PricingPlanPage />);
  const line = screen.getByRole("region", { name: "Every stop on the way to the WTC" });
  return within(line).getAllByRole("listitem");
}

describe("2027 pricing plan page", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("describes the edition without leaking objects into the metadata", async () => {
    const { metadata } = await loadPage();

    expect(metadata.title).toBe("Pricing Plan - DevBcn 2027");
    expect(metadata.description).toContain(edition2027.theme);
    expect(metadata.description).toContain("6-7 July 2027");
    expect(metadata.description).not.toContain("[object Object]");
  });

  it("lists every configured phase in order with its price", async () => {
    jest.setSystemTime(startDate.getTime() - 1000);
    const stops = await renderPage();

    expect(stops).toHaveLength(categories.length);
    categories.forEach(({ name, price }, index) => {
      expect(within(stops[index]).getByRole("heading", { level: 3 })).toHaveTextContent(name);
      expect(stops[index]).toHaveTextContent(price);
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Board early, pay less.");
  });

  it("announces the launch date and the first stop before sales open", async () => {
    jest.setSystemTime(startDate.getTime() - 1000);
    const stops = await renderPage();

    expect(screen.queryByRole("link", { name: "Buy a ticket" })).not.toBeInTheDocument();
    expect(screen.getAllByText(/Tickets go on sale/)[0]).toHaveTextContent("Tickets go on sale 1 February 2027.");
    expect(stops[0]).toHaveTextContent("Next stop");
    expect(stops.some((stop) => stop.getAttribute("aria-current") === "step")).toBe(false);
  });

  it("highlights the phase on sale and moves on when it ends", async () => {
    const [, earlyBird, regular] = categories;
    jest.setSystemTime(earlyBird.endDate.getTime() - 1000);
    const stops = await renderPage();

    expect(stops[1]).toHaveAttribute("aria-current", "step");
    expect(stops[1]).toHaveTextContent("On sale now");
    expect(stops[0]).toHaveTextContent("Ended");

    act(() => jest.advanceTimersByTime(regular.startDate.getTime() - earlyBird.endDate.getTime() + 1000));

    expect(stops[1]).not.toHaveAttribute("aria-current");
    expect(stops[2]).toHaveAttribute("aria-current", "step");
    expect(stops[2]).toHaveTextContent(regular.price);
  });

  it("links to the ticket shop while sales are open and tracks where the click came from", async () => {
    jest.setSystemTime(startDate.getTime() + 1000);
    await renderPage();
    const hero = screen.getByRole("region", { name: /board early/i });
    const buyLink = within(hero).getByRole("link", { name: "Buy a ticket" });

    expect(buyLink).toHaveAttribute("href", edition2027.tickets.url);
    fireEvent.click(buyLink);
    expect(trackTicketClick).toHaveBeenCalledWith("pricing_plan_hero", "2027");
    expect(screen.getByRole("link", { name: "Convince your boss" })).toHaveAttribute("href", "/2027/convince-your-boss");
  });

  it("says online sales have closed after the last phase", async () => {
    jest.setSystemTime(endDate.getTime() + 1);
    const stops = await renderPage();

    expect(screen.queryByRole("link", { name: "Buy a ticket" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Online ticket sales have closed.")).toHaveLength(2);
    expect(stops.every((stop) => stop.textContent?.includes("Ended"))).toBe(true);
  });
});

describe("shared pricing plan route", () => {
  it("pre-renders only archived editions because 2027 has its own route", async () => {
    const { generateStaticParams } = await import("@/app/[year]/pricing-plan/page");
    const params = await generateStaticParams();

    expect(params).not.toContainEqual({ year: "2027" });
    expect(params.length).toBeGreaterThan(0);
  });
});
