import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, render, screen, waitFor } from "@testing-library/react";
import ParallaxPhoto from "@/components/ui/ParallaxPhoto";
import { PARALLAX_PHOTOS } from "@/config/parallax-photos";

jest.mock("img-auto-parallax/define", () => ({}));

type ObserverCallback = (entries: Array<Pick<IntersectionObserverEntry, "isIntersecting">>) => void;

const observers: ObserverCallback[] = [];

class FakeIntersectionObserver {
  constructor(callback: ObserverCallback) {
    observers.push(callback);
  }
  observe = jest.fn();
  disconnect = jest.fn();
}

function setReducedMotion(matches: boolean) {
  jest.mocked(window.matchMedia).mockImplementation(
    (query: string) =>
      ({
        matches: query === "(prefers-reduced-motion: reduce)" && matches,
        media: query,
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(),
      }) as unknown as MediaQueryList
  );
}

function renderVenue() {
  return render(<ParallaxPhoto photo={PARALLAX_PHOTOS.venue} alt="Aerial view of the venue" sizes="100vw" />);
}

describe("ParallaxPhoto", () => {
  beforeEach(() => {
    observers.length = 0;
    setReducedMotion(false);
    Object.defineProperty(window, "IntersectionObserver", { configurable: true, writable: true, value: FakeIntersectionObserver });
    Object.defineProperty(navigator, "gpu", { configurable: true, value: {} });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, "gpu");
  });

  it("always renders the photo as an accessible image", () => {
    renderVenue();

    expect(screen.getByRole("img", { name: "Aerial view of the venue" })).toBeInTheDocument();
  });

  it("adds a decorative parallax layer with the build-time depth map once the photo is near the viewport", async () => {
    const { container } = renderVenue();
    expect(container.querySelector("img-auto-parallax")).not.toBeInTheDocument();

    act(() => {
      observers.forEach((callback) => callback([{ isIntersecting: true }]));
    });

    await waitFor(() => {
      expect(container.querySelector("img-auto-parallax")).toBeInTheDocument();
    });
    const layer = container.querySelector("img-auto-parallax");
    expect(layer).toHaveAttribute("src-depth", PARALLAX_PHOTOS.venue.depthSrc);
    expect(layer).toHaveAttribute("aria-hidden", "true");
  });

  it("keeps the static photo when the browser has no WebGPU", () => {
    Reflect.deleteProperty(navigator, "gpu");
    renderVenue();

    expect(observers).toHaveLength(0);
  });

  it("keeps the static photo when the visitor prefers reduced motion", () => {
    setReducedMotion(true);
    renderVenue();

    expect(observers).toHaveLength(0);
  });
});
