import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, render, screen } from "@testing-library/react";
import LanyardBadge2027 from "@/components/sections/home8/LanyardBadge2027";
import ScrollHeading2027 from "@/components/sections/home8/ScrollHeading2027";
import Section2027 from "@/components/sections/home8/section2027";
import { edition2027 } from "@/config/editions/2027";

type ObserverCallback = (entries: Array<Pick<IntersectionObserverEntry, "isIntersecting">>) => void;

const observers: ObserverCallback[] = [];

class FakeIntersectionObserver {
  constructor(callback: ObserverCallback) {
    observers.push(callback);
  }
  observe = jest.fn();
  disconnect = jest.fn();
}

function placeBelowViewport(top: number) {
  jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top } as DOMRect);
}

describe("2027 home design details", () => {
  beforeEach(() => {
    observers.length = 0;
    Object.defineProperty(window, "IntersectionObserver", { configurable: true, writable: true, value: FakeIntersectionObserver });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("keeps the heading readable as one accessible name", () => {
    render(<ScrollHeading2027 id="heading">Before you go</ScrollHeading2027>);

    expect(screen.getByRole("heading", { level: 2, name: "Before you go" })).toBeInTheDocument();
  });

  it("arms headings below the fold and reveals them when they scroll into view", () => {
    placeBelowViewport(window.innerHeight * 2);
    render(<ScrollHeading2027 id="heading">Before you go</ScrollHeading2027>);
    const heading = screen.getByRole("heading", { level: 2 });

    expect(heading).toHaveAttribute("data-reveal", "armed");
    act(() => {
      observers.forEach((callback) => callback([{ isIntersecting: true }]));
    });
    expect(heading).toHaveAttribute("data-reveal", "shown");
  });

  it("never hides a heading that is already on screen", () => {
    placeBelowViewport(0);
    render(<ScrollHeading2027 id="heading">Before you go</ScrollHeading2027>);

    expect(screen.getByRole("heading", { level: 2 })).toHaveAttribute("data-reveal", "static");
    expect(observers).toHaveLength(0);
  });

  it("shows the edition theme above the hero title", () => {
    render(<Section2027 />);

    expect(screen.getByText("The Agentic Edition")).toBeVisible();
    expect(screen.getByRole("heading", { level: 1, name: "DevBcn 2027" })).toBeVisible();
  });

  it("renders the lanyard badge as decoration carrying the edition theme", () => {
    const { container } = render(<LanyardBadge2027 />);
    const badge = container.querySelector(".lanyard-2027");

    expect(badge).toHaveAttribute("aria-hidden", "true");
    expect(badge).toHaveTextContent(edition2027.theme ?? "");
  });
});
