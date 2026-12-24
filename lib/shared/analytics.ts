import { AnalyticsDispatcher } from "./analytics/dispatcher";
import { ConsoleAnalyticsObserver } from "./analytics/observers/console-observer";
import { GoogleAnalyticsObserver } from "./analytics/observers/google-analytics-observer";
import { VercelAnalyticsObserver } from "./analytics/observers/vercel-observer";
import type { AnalyticsPayload } from "./analytics/types";

export { AnalyticsDispatcher } from "./analytics/dispatcher";
export type { AnalyticsEvent, AnalyticsObserver, AnalyticsPayload, AnalyticsWindow, GtagFn } from "./analytics/types";

export const analyticsDispatcher = new AnalyticsDispatcher([new VercelAnalyticsObserver(), new GoogleAnalyticsObserver(), new ConsoleAnalyticsObserver()]);

export function syncAnalyticsConsent(analyticsGranted: boolean): void {
  analyticsDispatcher.notifyConsentChange(analyticsGranted);
}

export function trackEvent(eventName: string, eventParams?: AnalyticsPayload): void {
  analyticsDispatcher.notify({ name: eventName, params: eventParams });
}

export function trackTicketClick(location: string, year?: string): void {
  trackEvent("buy_ticket_click", {
    location,
    year,
  });
}

export function trackSponsorshipClick(location: string, year?: string): void {
  trackEvent("sponsorship_contact_click", {
    location,
    year,
  });
}

export function trackCfpClick(location: string, year?: string): void {
  trackEvent("cfp_submit_click", {
    location,
    year,
  });
}

export function trackDiversityClick(location: string, year?: string): void {
  trackEvent("diversity_apply_click", {
    location,
    year,
  });
}

export function trackCalendarAdd(location: string, year?: string): void {
  trackEvent("add_to_calendar_click", {
    location,
    year,
  });
}

export function trackConvinceBossAction(action: string, year?: string): void {
  trackEvent("convince_boss_action", {
    action,
    year,
  });
}
