export type AnalyticsPayload = Record<string, string | number | boolean | null | undefined>;

export interface AnalyticsEvent {
  readonly name: string;
  readonly params?: AnalyticsPayload;
}

export interface AnalyticsObserver {
  readonly name: string;
  isEnabled(): boolean;
  track(event: AnalyticsEvent): void;
  onConsentChange?(analyticsGranted: boolean): void;
}

export type GtagConsentState = {
  readonly analytics_storage: "granted" | "denied";
  readonly ad_storage: "granted" | "denied";
  readonly ad_user_data: "granted" | "denied";
  readonly ad_personalization: "granted" | "denied";
};

export type GtagFn = {
  (command: "js", date: Date): void;
  (command: "config", targetId: string, config?: AnalyticsPayload): void;
  (command: "event", eventName: string, params?: AnalyticsPayload): void;
  (command: "consent", action: "default" | "update", params: GtagConsentState): void;
};

export interface AnalyticsWindow extends Window {
  dataLayer?: unknown[];
  gtag?: GtagFn;
}
