import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, render, screen } from "@testing-library/react";
import { getTicketSaleWindow } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import type { Sponsor, Sponsors } from "@/config/editions/types";

const emptySponsors: Sponsors = {
  top: null,
  premium: null,
  regular: null,
  communities: null,
  basic: null,
  media_partners: null,
  supporters: null,
};

const defaultPastSponsors: Sponsor[] = [
  { name: "GFT", website: "https://www.gft.com/es/es/", image: "/assets/img/all-images/sponsors/GFT.jpg" },
  { name: "AWS", website: "https://aws.amazon.com/", image: "https://fukvfjejcwkjuxahpbxx.supabase.co/storage/v1/object/public/sponsor_logos/aws.svg" },
];

const mockGetSponsorsForEdition = jest.fn<() => Promise<Sponsors>>();
const mockGetPastFeaturedSponsors = jest.fn<() => Promise<Sponsor[]>>();

jest.mock("@/lib/supabase/public-queries", () => ({
  __esModule: true,
  getSponsorsForEdition: () => mockGetSponsorsForEdition(),
  getPastFeaturedSponsors: () => mockGetPastFeaturedSponsors(),
}));

const loadHomePage = async () => (await import("@/app/2027/page")).default;

const { startDate, endDate } = getTicketSaleWindow(edition2027);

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
    mockGetSponsorsForEdition.mockResolvedValue({ ...emptySponsors });
    mockGetPastFeaturedSponsors.mockResolvedValue(defaultPastSponsors);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it("defers video across breakpoint changes and responds to them after interaction", async () => {
    const HomePage = await loadHomePage();
    const element = await HomePage();
    const desktop = createMediaQuery("(min-width: 992px) and (pointer: fine)");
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
        const { container } = render(element);
        const video = () => container.querySelector("video");

        changeMatch(desktop, true);
        expect(video()).not.toBeInTheDocument();

        act(() => {
          window.dispatchEvent(new Event("pointerdown"));
        });
        expect(video()).toHaveAttribute("src", edition2027.hero.desktopVideo);
        const videoWindow = container.querySelector(".hero8-video__media");
        expect(videoWindow).toHaveAttribute("data-visible", "false");
        act(() => {
          video()?.dispatchEvent(new Event("play"));
        });
        expect(videoWindow).toHaveAttribute("data-visible", "true");

        changeMatch(desktop, false);
        expect(video()).toHaveAttribute("src", edition2027.hero.mobileVideo);

        changeMatch(reducedMotion, true);
        expect(video()).not.toBeInTheDocument();
        expect(videoWindow).toHaveAttribute("data-visible", "false");
        changeMatch(desktop, true);
        expect(video()).not.toBeInTheDocument();
      }
    );
  });

  it("keeps the video paused when the user paused it and the breakpoint swaps the source", async () => {
    const HomePage = await loadHomePage();
    const element = await HomePage();
    const desktop = createMediaQuery("(min-width: 992px) and (pointer: fine)");
    const reducedMotion = createMediaQuery("(prefers-reduced-motion: reduce)");
    jest.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);

    await jest.mocked(window.matchMedia).withImplementation(
      (query) => [desktop, reducedMotion].find((mediaQuery) => mediaQuery.media === query) ?? createMediaQuery(query),
      async () => {
        desktop.matches = true;
        const { container } = render(element);
        const video = () => container.querySelector("video");

        act(() => {
          window.dispatchEvent(new Event("pointerdown"));
        });
        expect(video()).toHaveProperty("autoplay", true);
        act(() => {
          video()?.dispatchEvent(new Event("play"));
        });

        Object.defineProperty(video(), "paused", { configurable: true, value: false });
        await act(async () => {
          screen.getByRole("button", { name: "Pause background video" }).click();
        });

        desktop.matches = false;
        act(() => {
          desktop.dispatchEvent(new Event("change"));
        });
        expect(video()).toHaveAttribute("src", edition2027.hero.mobileVideo);
        expect(video()).toHaveProperty("autoplay", false);
      }
    );
  });

  it("shows the edition heading and links to the conference while submissions and sales are closed", async () => {
    jest.setSystemTime(edition2027.cfp.startDay.getTime() - 1000);
    const HomePage = await loadHomePage();
    const { container } = render(await HomePage());

    expect(screen.getByRole("heading", { name: "DevBcn 2027", level: 1 })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Meet the people behind the talks", level: 2 })).toBeVisible();
    const exploreLink = screen.getByRole("link", { name: "Explore the conference" });
    const sponsorLink = screen.getByRole("link", { name: "Become a Sponsor" });
    expect(exploreLink).toHaveAttribute("href", "#tickets");
    expect(exploreLink).toHaveClass("button-2027", "button-2027--primary");
    expect(sponsorLink).toHaveAttribute("href", "/2027/sponsorship");
    expect(sponsorLink).toHaveClass("button-2027");
    expect(screen.getByRole("link", { name: "AMA Sessions" })).toHaveAttribute("href", "/2027/ama");
    expect(screen.getByRole("link", { name: "Speaking Mentoring" })).toHaveAttribute("href", "/2027/mentoring");
    expect(screen.getByRole("link", { name: "Meet the track committee & CFP dates" })).toHaveAttribute("href", "/2027/cfp");
    expect(screen.getByRole("heading", { name: "Topics & concepts", level: 3 })).toBeVisible();
    const conceptsList = screen.getByRole("list", { name: "Topics & concepts" });
    for (const concept of ["Coding Process", "Harness", "Cloud", "Product Building", "Leadership"]) {
      expect(conceptsList).toHaveTextContent(concept);
    }
    expect(screen.getByText("And many more …")).toBeVisible();
    expect(screen.getByRole("link", { name: "Plan your visit" })).toHaveAttribute("href", "/2027/travel");
    const timer = screen.getByRole("timer", { name: "Countdown to DevBcn 2027" });
    expect(timer).toHaveAttribute("aria-live", "off");
    expect(screen.getByRole("link", { name: "View ticket prices" })).toHaveAttribute("href", "/2027/pricing-plan");
    expect(screen.getByRole("link", { name: "diversity sponsorship programme" })).toHaveAttribute("href", "/2027/diversity");

    const tickets = screen.getByRole("region", { name: "Countdown to DevBcn 2027" });
    const tracks = screen.getByRole("region", { name: "Conference tracks" });
    const experience = screen.getByRole("region", { name: "Meet the people behind the talks" });
    const figures = screen.getByRole("region", { name: "DevBcn by the numbers" });
    const sponsors = screen.getByRole("region", { name: "Sponsors" });
    const faq = screen.getByRole("region", { name: "Before you go" });
    const sponsorList = screen.getByRole("list", { name: "Past sponsors" });
    expect(tickets.compareDocumentPosition(tracks)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(tracks.compareDocumentPosition(experience)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(experience.compareDocumentPosition(figures)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(figures).toHaveTextContent("600+");
    expect(sponsors).toHaveTextContent("Past sponsors");
    expect(screen.getByAltText("AWS")).toBeInTheDocument();
    expect(sponsorList.querySelectorAll("li").length).toBeGreaterThan(0);
    expect(sponsorList.querySelectorAll("a")).toHaveLength(0);
    expect(container.querySelector(".swiper")).not.toBeInTheDocument();
    expect(sponsors.compareDocumentPosition(faq)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    const closingHeading = screen.getByRole("heading", { name: /See you at the WTC on/i, level: 2 });
    expect(closingHeading).toBeVisible();
    expect(screen.getByRole("link", { name: "See ticket phases" })).toHaveAttribute("href", "/2027/pricing-plan");
    expect(screen.getByRole("link", { name: "Sponsor DevBcn 2027" })).toHaveAttribute("href", "/2027/sponsorship");
    expect(screen.getByRole("link", { name: "Make the case to your manager" })).toHaveAttribute("href", "/2027/convince-your-boss");
    expect(screen.queryByRole("link", { name: "Buy a ticket" })).not.toBeInTheDocument();
  });

  it("keeps the event countdown running when the configured ticket link opens", async () => {
    jest.setSystemTime(startDate.getTime() - 10_000);
    const HomePage = await loadHomePage();
    const { unmount } = render(await HomePage());

    const timer = screen.getByRole("timer", { name: "Countdown to DevBcn 2027" });
    expect(timer).not.toBeEmptyDOMElement();
    expect(screen.queryByRole("link", { name: "Buy a ticket" })).not.toBeInTheDocument();

    act(() => jest.advanceTimersByTime(10_000));
    expect(timer).not.toBeEmptyDOMElement();
    const buyTicketLink = screen.getByRole("link", { name: "Buy a ticket" });
    expect(buyTicketLink).toHaveAttribute("href", edition2027.tickets.url);
    expect(buyTicketLink).toHaveClass("button-2027", "button-2027--primary");

    unmount();
    jest.setSystemTime(endDate.getTime() + 1);
    render(await HomePage());
    expect(screen.queryByRole("link", { name: "Buy a ticket" })).not.toBeInTheDocument();
    expect(screen.getByText("Online ticket sales have closed.")).toBeVisible();
    expect(screen.getByRole("timer", { name: "Countdown to DevBcn 2027" })).not.toBeEmptyDOMElement();
  });

  it("renders confirmed 2027 sponsors from Supabase when available", async () => {
    mockGetSponsorsForEdition.mockResolvedValue({
      ...emptySponsors,
      top: [{ name: "AWS", website: "https://aws.amazon.com/", image: "/assets/img/aws.svg" }],
    });

    const HomePage = await loadHomePage();
    render(await HomePage());

    expect(screen.queryByRole("list", { name: "Past sponsors" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Top", level: 5 })).toBeInTheDocument();
    expect(screen.getByAltText("AWS")).toBeInTheDocument();
  });

  it("counts down to the configured start of the conference", async () => {
    jest.setSystemTime(edition2027.event.startDay.getTime() - 10_000);
    const HomePage = await loadHomePage();
    render(await HomePage());

    const timer = screen.getByRole("timer", { name: "Countdown to DevBcn 2027" });
    expect(timer).toHaveTextContent(/10\s+Seconds/);
    act(() => jest.advanceTimersByTime(1000));
    expect(timer).toHaveTextContent(/9\s+Seconds/);
    act(() => jest.advanceTimersByTime(9000));
    expect(timer).toBeEmptyDOMElement();
  });
});
