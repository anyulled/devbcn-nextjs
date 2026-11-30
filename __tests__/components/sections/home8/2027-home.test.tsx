import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, render, screen } from "@testing-library/react";
import HomePage from "@/app/2027/page";
import { edition2027 } from "@/config/editions/2027";

jest.mock("@/components/sections/home8/section4", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/elements/TrackBadges", () => ({ __esModule: true, default: () => null }));

function createMediaQuery(media: string) {
  return Object.assign(new EventTarget(), {
    media,
    matches: false,
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
  });
}

describe("2027 home page", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(edition2027.event.startDay.getTime() - 10_000));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("defers video across breakpoint changes and responds to them after interaction", () => {
    const desktop = createMediaQuery("(min-width: 768px)");
    const reducedMotion = createMediaQuery("(prefers-reduced-motion: reduce)");
    const changeMatch = (query: ReturnType<typeof createMediaQuery>, matches: boolean) => {
      query.matches = matches;
      act(() => {
        query.dispatchEvent(new Event("change"));
      });
    };

    jest.mocked(window.matchMedia).withImplementation(
      (query) => [desktop, reducedMotion].find((mediaQuery) => mediaQuery.media === query) ?? createMediaQuery(query),
      () => {
        const { container } = render(<HomePage />);
        const video = () => container.querySelector("video");

        changeMatch(desktop, true);
        expect(video()).not.toBeInTheDocument();

        act(() => {
          window.dispatchEvent(new Event("pointerdown"));
        });
        expect(video()).toHaveAttribute("src", edition2027.hero.desktopVideo);

        changeMatch(desktop, false);
        expect(video()).toHaveAttribute("src", edition2027.hero.mobileVideo);

        changeMatch(reducedMotion, true);
        expect(video()).not.toBeInTheDocument();
        changeMatch(desktop, true);
        expect(video()).not.toBeInTheDocument();
      }
    );
  });

  it("replaces the taking-shape messages with a live event countdown", () => {
    render(<HomePage />);

    expect(screen.queryByText(/taking shape/i)).not.toBeInTheDocument();
    expect(screen.queryByAltText("DevBcn - Barcelona Developers Conference")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "The Barcelona Developers Conference", level: 1 })).toHaveClass("visually-hidden");
    expect(screen.getByRole("link", { name: "Become a Sponsor" })).toHaveAttribute("href", "/2027/sponsorship");
    expect(screen.queryByRole("link", { name: "Reserve Your Seat" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Become a Speaker" })).not.toBeInTheDocument();
    expect(screen.getByText(/AMA Sessions and Speaking Mentoring will return/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "What is the Barcelona Developers Conference?" })).toBeInTheDocument();
    const convinceBossLinks = screen.getAllByRole("link", { name: "Convince your Boss" });
    expect(convinceBossLinks.length).toBeGreaterThan(0);
    convinceBossLinks.forEach((link) => expect(link).toHaveAttribute("href", "/2027/convince-your-boss"));
    expect(screen.getByRole("link", { name: "AMA Sessions" })).toHaveAttribute("href", "/2027/ama");
    expect(screen.getByRole("link", { name: "Speaking Mentoring" })).toHaveAttribute("href", "/2027/mentoring");
    expect(screen.queryByText("More than Java & Cloud")).not.toBeInTheDocument();
    expect(screen.queryByText("Community & Networking")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Countdown to DevBcn 2027")).toHaveTextContent(/10\s+Seconds/);

    act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByLabelText("Countdown to DevBcn 2027")).toHaveTextContent(/9\s+Seconds/);

    act(() => jest.advanceTimersByTime(9000));
    expect(screen.getByLabelText("Countdown to DevBcn 2027")).toBeEmptyDOMElement();
  });
});
