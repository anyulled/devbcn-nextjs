import { track } from "@vercel/analytics";
import type { AnalyticsEvent, AnalyticsObserver } from "../types";

export class VercelAnalyticsObserver implements AnalyticsObserver {
  readonly name = "vercel";

  isEnabled(): boolean {
    return process.env.NEXT_PUBLIC_ENABLE_VERCEL_ANALYTICS !== "false";
  }

  track(event: AnalyticsEvent): void {
    track(event.name, event.params);
  }
}
