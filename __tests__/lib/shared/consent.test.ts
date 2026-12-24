import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import {
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  clearGoogleAnalyticsCookies,
  readStoredConsent,
  setGoogleAnalyticsDisabled,
  writeStoredConsent,
} from "@/lib/shared/consent";

describe("consent storage and cookies", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    document.cookie = "_ga=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    document.cookie = "_ga_ABC123=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    Reflect.deleteProperty(window, "ga-disable-G-0BG1LNPT11");
  });

  it("writes and reads valid stored consent records", () => {
    const written = writeStoredConsent(true);
    expect(written.version).toBe(CONSENT_VERSION);
    expect(written.analytics).toBe(true);

    const readBack = readStoredConsent();
    expect(readBack).toEqual(written);
  });

  it("returns null and logs on corrupted localStorage values", () => {
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    window.localStorage.setItem(CONSENT_STORAGE_KEY, "{not-valid-json");

    expect(readStoredConsent()).toBeNull();
    expect(consoleErrorSpy).toHaveBeenCalled();

    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({ version: 99, analytics: true }));
    expect(readStoredConsent()).toBeNull();
    consoleErrorSpy.mockRestore();
  });

  it("clears _ga and _ga_* cookies without removing unrelated cookies", () => {
    document.cookie = "_ga=GA1.1.111.222; path=/";
    document.cookie = "_ga_ABC123=GS1.1.333; path=/";
    document.cookie = "session_pref=keep; path=/";

    clearGoogleAnalyticsCookies();

    expect(document.cookie).not.toContain("_ga=");
    expect(document.cookie).not.toContain("_ga_ABC123=");
    expect(document.cookie).toContain("session_pref=keep");
  });

  it("sets ga-disable window flag cleanly", () => {
    setGoogleAnalyticsDisabled("G-0BG1LNPT11", true);
    expect(Reflect.get(window, "ga-disable-G-0BG1LNPT11")).toBe(true);

    setGoogleAnalyticsDisabled("G-0BG1LNPT11", false);
    expect(Reflect.get(window, "ga-disable-G-0BG1LNPT11")).toBe(false);
  });
});
