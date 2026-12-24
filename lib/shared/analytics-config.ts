export const DEFAULT_GA_MEASUREMENT_ID = "G-0BG1LNPT11";

const EXCLUDED_ANALYTICS_PREFIXES = ["/admin", "/sponsor", "/scanner"] as const;

export function getGaMeasurementId(env?: Readonly<Record<string, string | undefined>>): string | undefined {
  const raw = env ? env.NEXT_PUBLIC_GA_MEASUREMENT_ID : process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  if (raw === undefined) {
    return DEFAULT_GA_MEASUREMENT_ID;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function shouldEnableVercelTelemetry(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env.NODE_ENV === "production" && Boolean(env.VERCEL || env.NEXT_PUBLIC_VERCEL_ENV) && env.NEXT_PUBLIC_ENABLE_VERCEL_ANALYTICS !== "false";
}

export function shouldEnableGoogleAnalytics(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  if (!getGaMeasurementId(env)) {
    return false;
  }
  if (env.NEXT_PUBLIC_ENABLE_GA_ANALYTICS === "false") {
    return false;
  }
  if (env.NEXT_PUBLIC_ENABLE_GA_ANALYTICS === "true") {
    return true;
  }
  const vercelEnv = env.VERCEL_ENV ?? env.NEXT_PUBLIC_VERCEL_ENV;
  return env.NODE_ENV === "production" && vercelEnv === "production";
}

export function isExcludedAnalyticsPath(pathname: string | null | undefined): boolean {
  if (!pathname) {
    return false;
  }
  return EXCLUDED_ANALYTICS_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
