import type { AnalyticsEvent, AnalyticsObserver } from "./types";

export class AnalyticsDispatcher {
  private readonly observers = new Map<string, AnalyticsObserver>();

  constructor(initialObservers: ReadonlyArray<AnalyticsObserver> = []) {
    for (const observer of initialObservers) {
      this.subscribe(observer);
    }
  }

  subscribe(observer: AnalyticsObserver): void {
    this.observers.set(observer.name, observer);
  }

  unsubscribe(observerName: string): void {
    this.observers.delete(observerName);
  }

  getObservers(): ReadonlyArray<AnalyticsObserver> {
    return Array.from(this.observers.values());
  }

  notify(event: AnalyticsEvent): void {
    for (const observer of this.observers.values()) {
      try {
        if (observer.isEnabled()) {
          observer.track(event);
        }
      } catch (error) {
        console.error("[Analytics] Observer failed:", observer.name, error);
      }
    }
  }

  notifyConsentChange(analyticsGranted: boolean): void {
    for (const observer of this.observers.values()) {
      try {
        observer.onConsentChange?.(analyticsGranted);
      } catch (error) {
        console.error("[Analytics] Observer consent update failed:", observer.name, error);
      }
    }
  }
}
