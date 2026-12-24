import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { track as vercelTrack } from "@vercel/analytics";
import type { AnalyticsObserver, AnalyticsWindow, GtagFn } from "@/lib/shared/analytics";

const mockTrack = jest.mocked(vercelTrack);

function installGtagMock() {
  const gtagMock = jest.fn();
  (window as AnalyticsWindow).gtag = gtagMock as unknown as GtagFn;
  return gtagMock;
}

describe("analytics", () => {
  beforeEach(() => {
    mockTrack.mockClear();
    window.history.pushState({}, "", "/2027");
    const analyticsWindow = window as AnalyticsWindow;
    delete analyticsWindow.gtag;
    delete analyticsWindow.dataLayer;
    Reflect.deleteProperty(window, "ga-disable-G-0BG1LNPT11");
  });

  afterEach(() => {
    window.history.pushState({}, "", "/");
    document.cookie = "_ga=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    document.cookie = "_ga_TEST=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
  });

  it("sends custom events only to Vercel Analytics before Google Analytics consent is granted", async () => {
    const { syncAnalyticsConsent, trackEvent } = await import("@/lib/shared/analytics");
    syncAnalyticsConsent(false);
    const payload = { location: "hero", year: "2027" };

    trackEvent("buy_ticket_click", payload);

    expect(mockTrack).toHaveBeenCalledWith("buy_ticket_click", payload);
    expect(window).not.toHaveProperty("gtag");
  });

  it("broadcasts events to both Vercel Analytics and Google Analytics when consent is granted", async () => {
    const gtagMock = installGtagMock();

    const { syncAnalyticsConsent, trackTicketClick } = await import("@/lib/shared/analytics");
    syncAnalyticsConsent(true);
    gtagMock.mockClear();

    trackTicketClick("header", "2027");

    expect(mockTrack).toHaveBeenCalledWith("buy_ticket_click", { location: "header", year: "2027" });
    expect(gtagMock).toHaveBeenCalledWith("event", "buy_ticket_click", { location: "header", year: "2027" });
  });

  it("disables GA tracking and clears _ga cookies when consent is revoked", async () => {
    const { GoogleAnalyticsObserver } = await import("@/lib/shared/analytics/observers/google-analytics-observer");
    const gtagMock = installGtagMock();
    document.cookie = "_ga=GA1.1.123456.789; path=/";
    document.cookie = "_ga_TEST=GS1.1.999; path=/";

    const observer = new GoogleAnalyticsObserver("G-0BG1LNPT11");
    observer.onConsentChange(true);
    expect(observer.isEnabled()).toBe(true);
    expect(Reflect.get(window, "ga-disable-G-0BG1LNPT11")).toBe(false);

    observer.onConsentChange(false);
    expect(observer.isEnabled()).toBe(false);
    expect(Reflect.get(window, "ga-disable-G-0BG1LNPT11")).toBe(true);
    expect(gtagMock).toHaveBeenLastCalledWith("consent", "update", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    expect(document.cookie).not.toContain("_ga=");
    expect(document.cookie).not.toContain("_ga_TEST=");
  });

  it("suppresses Google Analytics events on excluded portal paths", async () => {
    const { GoogleAnalyticsObserver } = await import("@/lib/shared/analytics/observers/google-analytics-observer");
    installGtagMock();
    window.history.pushState({}, "", "/admin/social-planner");

    const observer = new GoogleAnalyticsObserver("G-0BG1LNPT11");
    observer.onConsentChange(true);

    expect(observer.isEnabled()).toBe(false);
  });

  it("supports Observer subscribe, unsubscribe, and isolates failing observers", async () => {
    const { AnalyticsDispatcher } = await import("@/lib/shared/analytics");
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const brokenObserver: AnalyticsObserver = {
      name: "broken",
      isEnabled: () => true,
      track: () => {
        throw new Error("boom");
      },
    };
    const receivedEvents: string[] = [];
    const healthyObserver: AnalyticsObserver = {
      name: "healthy",
      isEnabled: () => true,
      track: (event) => {
        receivedEvents.push(event.name);
      },
    };

    const dispatcher = new AnalyticsDispatcher([brokenObserver, healthyObserver]);
    dispatcher.notify({ name: "cfp_submit_click", params: { location: "hero" } });

    expect(receivedEvents).toEqual(["cfp_submit_click"]);
    expect(consoleErrorSpy).toHaveBeenCalled();

    dispatcher.unsubscribe("healthy");
    expect(dispatcher.getObservers().map((observer) => observer.name)).toEqual(["broken"]);
    consoleErrorSpy.mockRestore();
  });

  it("respects Vercel Analytics kill switch on VercelAnalyticsObserver", async () => {
    const { VercelAnalyticsObserver } = await import("@/lib/shared/analytics/observers/vercel-observer");
    const originalValue = process.env.NEXT_PUBLIC_ENABLE_VERCEL_ANALYTICS;
    process.env.NEXT_PUBLIC_ENABLE_VERCEL_ANALYTICS = "false";
    const observer = new VercelAnalyticsObserver();
    expect(observer.isEnabled()).toBe(false);

    delete process.env.NEXT_PUBLIC_ENABLE_VERCEL_ANALYTICS;
    expect(observer.isEnabled()).toBe(true);

    if (originalValue !== undefined) {
      process.env.NEXT_PUBLIC_ENABLE_VERCEL_ANALYTICS = originalValue;
    }
  });

  it("emits domain helper events with expected names and payloads", async () => {
    const { trackSponsorshipClick, trackCfpClick, trackDiversityClick, trackCalendarAdd, trackConvinceBossAction } = await import("@/lib/shared/analytics");

    trackSponsorshipClick("hero", "2027");
    trackCfpClick("cfp_hero", "2027");
    trackDiversityClick("diversity_hero", "2027");
    trackCalendarAdd("talk_detail", "2026");
    trackConvinceBossAction("copy_letter", "2027");

    expect(mockTrack).toHaveBeenNthCalledWith(1, "sponsorship_contact_click", { location: "hero", year: "2027" });
    expect(mockTrack).toHaveBeenNthCalledWith(2, "cfp_submit_click", { location: "cfp_hero", year: "2027" });
    expect(mockTrack).toHaveBeenNthCalledWith(3, "diversity_apply_click", { location: "diversity_hero", year: "2027" });
    expect(mockTrack).toHaveBeenNthCalledWith(4, "add_to_calendar_click", { location: "talk_detail", year: "2026" });
    expect(mockTrack).toHaveBeenNthCalledWith(5, "convince_boss_action", { action: "copy_letter", year: "2027" });
  });
});
