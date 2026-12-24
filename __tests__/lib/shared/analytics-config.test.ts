import { describe, expect, it } from "@jest/globals";
import {
  DEFAULT_GA_MEASUREMENT_ID,
  getGaMeasurementId,
  isExcludedAnalyticsPath,
  shouldEnableGoogleAnalytics,
  shouldEnableVercelTelemetry,
} from "@/lib/shared/analytics-config";

describe("analytics-config", () => {
  it("falls back to G-0BG1LNPT11 when NEXT_PUBLIC_GA_MEASUREMENT_ID is unset", () => {
    expect(getGaMeasurementId({})).toBe(DEFAULT_GA_MEASUREMENT_ID);
    expect(getGaMeasurementId({ NEXT_PUBLIC_GA_MEASUREMENT_ID: "  G-CUSTOM123  " })).toBe("G-CUSTOM123");
    expect(getGaMeasurementId({ NEXT_PUBLIC_GA_MEASUREMENT_ID: "   " })).toBeUndefined();
  });

  it("enables Google Analytics only in Vercel production by default", () => {
    expect(shouldEnableGoogleAnalytics({ NODE_ENV: "production", VERCEL_ENV: "production" })).toBe(true);
    expect(shouldEnableGoogleAnalytics({ NODE_ENV: "production", NEXT_PUBLIC_VERCEL_ENV: "production" })).toBe(true);
    expect(shouldEnableGoogleAnalytics({ NODE_ENV: "production", VERCEL_ENV: "preview" })).toBe(false);
    expect(shouldEnableGoogleAnalytics({ NODE_ENV: "development", VERCEL_ENV: "development" })).toBe(false);
    expect(shouldEnableGoogleAnalytics({ NODE_ENV: "production" })).toBe(false);
  });

  it("supports explicit GA enable/disable overrides", () => {
    expect(shouldEnableGoogleAnalytics({ NODE_ENV: "development", NEXT_PUBLIC_ENABLE_GA_ANALYTICS: "true" })).toBe(true);
    expect(shouldEnableGoogleAnalytics({ NODE_ENV: "production", VERCEL_ENV: "production", NEXT_PUBLIC_ENABLE_GA_ANALYTICS: "false" })).toBe(false);
    expect(shouldEnableGoogleAnalytics({ NODE_ENV: "production", VERCEL_ENV: "production", NEXT_PUBLIC_GA_MEASUREMENT_ID: "" })).toBe(false);
  });

  it("reuses existing Vercel telemetry flags", () => {
    expect(shouldEnableVercelTelemetry({ NODE_ENV: "production", VERCEL: "1" })).toBe(true);
    expect(shouldEnableVercelTelemetry({ NODE_ENV: "production", VERCEL: "1", NEXT_PUBLIC_ENABLE_VERCEL_ANALYTICS: "false" })).toBe(false);
    expect(shouldEnableVercelTelemetry({ NODE_ENV: "development", VERCEL: "1" })).toBe(false);
  });

  it("identifies internal portal routes excluded from analytics and consent prompts", () => {
    expect(isExcludedAnalyticsPath("/admin")).toBe(true);
    expect(isExcludedAnalyticsPath("/admin/social-planner")).toBe(true);
    expect(isExcludedAnalyticsPath("/sponsor/dashboard")).toBe(true);
    expect(isExcludedAnalyticsPath("/scanner")).toBe(true);
    expect(isExcludedAnalyticsPath("/2027")).toBe(false);
    expect(isExcludedAnalyticsPath("/privacy")).toBe(false);
    expect(isExcludedAnalyticsPath(null)).toBe(false);
  });
});
