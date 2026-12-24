export const CONSENT_STORAGE_KEY = "devbcn_cookie_consent";
export const CONSENT_VERSION = 1;

export interface ConsentPreferences {
  readonly necessary: true;
  readonly analytics: boolean;
}

export interface StoredConsent {
  readonly version: typeof CONSENT_VERSION;
  readonly analytics: boolean;
  readonly updatedAt: string;
}

export type ConsentStatus = "unknown" | "decided";

function isStoredConsent(value: unknown): value is StoredConsent {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Partial<StoredConsent>;
  return candidate.version === CONSENT_VERSION && typeof candidate.analytics === "boolean" && typeof candidate.updatedAt === "string";
}

export function readStoredConsent(): StoredConsent | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return isStoredConsent(parsed) ? parsed : null;
  } catch (error) {
    console.error("[Consent] Failed to read stored consent", error);
    return null;
  }
}

export function writeStoredConsent(analytics: boolean): StoredConsent {
  const record: StoredConsent = {
    version: CONSENT_VERSION,
    analytics,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window === "undefined") {
    return record;
  }
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
  } catch (error) {
    console.error("[Consent] Failed to persist consent", error);
  }
  return record;
}

function getCookieClearDomains(hostname: string): ReadonlyArray<string | undefined> {
  if (!hostname) {
    return [undefined];
  }
  const parts = hostname.split(".");
  const rootDomain = parts.length >= 2 ? `.${parts.slice(-2).join(".")}` : undefined;
  return Array.from(new Set([undefined, hostname, `.${hostname}`, rootDomain]));
}

function expireCookie(name: string, domain: string | undefined): void {
  const domainSegment = domain ? ` domain=${domain};` : "";
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/;${domainSegment} SameSite=Lax`;
}

export function clearGoogleAnalyticsCookies(): void {
  if (typeof document === "undefined") {
    return;
  }
  const cookieNames = document.cookie
    .split(";")
    .map((entry) => entry.trim().split("=")[0]?.trim())
    .filter((name): name is string => Boolean(name) && (name === "_ga" || name.startsWith("_ga_")));

  const hostname = typeof window !== "undefined" ? window.location.hostname : "";
  const domains = getCookieClearDomains(hostname);

  for (const cookieName of cookieNames) {
    for (const domain of domains) {
      expireCookie(cookieName, domain);
    }
  }
}

export function setGoogleAnalyticsDisabled(measurementId: string, disabled: boolean): void {
  if (typeof window === "undefined" || !measurementId) {
    return;
  }
  Reflect.set(window, `ga-disable-${measurementId}`, disabled);
}
