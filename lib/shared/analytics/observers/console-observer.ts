import type { AnalyticsEvent, AnalyticsObserver } from "../types";

export class ConsoleAnalyticsObserver implements AnalyticsObserver {
  readonly name = "console";

  isEnabled(): boolean {
    return process.env.NODE_ENV === "development";
  }

  track(event: AnalyticsEvent): void {
    console.log("[Analytics]", event.name, event.params);
  }
}
