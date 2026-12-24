import { getGaMeasurementId, isExcludedAnalyticsPath } from "@/lib/shared/analytics-config";
import { clearGoogleAnalyticsCookies, setGoogleAnalyticsDisabled } from "@/lib/shared/consent";
import type { AnalyticsEvent, AnalyticsObserver, AnalyticsPayload, AnalyticsWindow, GtagFn } from "../types";

function getGtag(): GtagFn | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }
  const candidate = (window as AnalyticsWindow).gtag;
  return typeof candidate === "function" ? candidate : undefined;
}

function sanitizeEventParams(params?: AnalyticsPayload): AnalyticsPayload | undefined {
  if (!params) {
    return undefined;
  }
  const cleanEntries = Object.entries(params).filter(([, value]) => value !== undefined);
  return Object.fromEntries(cleanEntries);
}

export class GoogleAnalyticsObserver implements AnalyticsObserver {
  readonly name = "google-analytics";
  private analyticsConsentGranted = false;

  constructor(private readonly measurementIdOverride?: string) {}

  private resolveMeasurementId(): string | undefined {
    return this.measurementIdOverride ?? getGaMeasurementId();
  }

  isEnabled(): boolean {
    return (
      typeof window !== "undefined" &&
      this.analyticsConsentGranted &&
      !isExcludedAnalyticsPath(window.location.pathname) &&
      Boolean(this.resolveMeasurementId()) &&
      typeof getGtag() === "function"
    );
  }

  track(event: AnalyticsEvent): void {
    const gtag = getGtag();
    if (!gtag) {
      return;
    }
    gtag("event", event.name, sanitizeEventParams(event.params) ?? {});
  }

  onConsentChange(analyticsGranted: boolean): void {
    this.analyticsConsentGranted = analyticsGranted;
    const measurementId = this.resolveMeasurementId();
    if (measurementId) {
      setGoogleAnalyticsDisabled(measurementId, !analyticsGranted);
    }

    const gtag = getGtag();
    if (gtag) {
      gtag("consent", "update", {
        analytics_storage: analyticsGranted ? "granted" : "denied",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      });
    }

    if (!analyticsGranted) {
      clearGoogleAnalyticsCookies();
    }
  }
}
