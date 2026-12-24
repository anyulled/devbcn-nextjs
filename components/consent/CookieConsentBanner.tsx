"use client";

import "@/styles/components/_cookie-consent.scss";
import { isExcludedAnalyticsPath } from "@/lib/shared/analytics-config";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCookieConsent } from "./CookieConsentProvider";

interface CookiePreferencesModalProps {
  readonly initialAnalytics: boolean;
  readonly onAcceptAll: () => void;
  readonly onRejectNonEssential: () => void;
  readonly onSavePreferences: (analytics: boolean) => void;
  readonly onClose: () => void;
}

function CookiePreferencesModal({ initialAnalytics, onAcceptAll, onRejectNonEssential, onSavePreferences, onClose }: Readonly<CookiePreferencesModalProps>) {
  const [analyticsEnabled, setAnalyticsEnabled] = useState(initialAnalytics);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setAnalyticsEnabled(initialAnalytics);
  }, [initialAnalytics]);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [onClose]);

  return (
    <div
      className="cookie-consent-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="cookie-consent-modal" role="dialog" aria-modal="true" aria-labelledby="cookie-preferences-title">
        <div className="cookie-consent-modal__header">
          <h2 id="cookie-preferences-title">Cookie Preferences</h2>
          <button ref={closeButtonRef} type="button" className="cookie-consent-modal__close" onClick={onClose} aria-label="Close cookie preferences">
            ×
          </button>
        </div>

        <p className="cookie-consent-modal__intro">
          Manage your privacy preferences for DevBcn. You can update or withdraw your consent at any time. Read our{" "}
          <Link href="/privacy" onClick={onClose}>
            Privacy Policy
          </Link>{" "}
          for full details.
        </p>

        <div className="cookie-consent-modal__categories">
          <div className="cookie-consent-modal__category">
            <div className="cookie-consent-modal__category-header">
              <span className="cookie-consent-modal__category-title">Strictly necessary</span>
              <span className="cookie-consent-modal__badge">Always active</span>
            </div>
            <p className="cookie-consent-modal__category-desc">
              Required for website operation, authentication sessions, and saving your cookie consent choice. Cookie-less Vercel Web Analytics and Speed
              Insights also run without storing cookies.
            </p>
          </div>

          <div className="cookie-consent-modal__category">
            <div className="cookie-consent-modal__category-header">
              <label htmlFor="consent-analytics-toggle" className="cookie-consent-modal__category-title">
                Analytics (Google Analytics 4)
              </label>
              <label className="cookie-consent-modal__toggle">
                <input
                  id="consent-analytics-toggle"
                  type="checkbox"
                  checked={analyticsEnabled}
                  onChange={(event) => setAnalyticsEnabled(event.target.checked)}
                />
                <span>{analyticsEnabled ? "Enabled" : "Disabled"}</span>
              </label>
            </div>
            <p className="cookie-consent-modal__category-desc">
              Helps us understand page views and key interactions (such as ticket, CFP, and sponsorship clicks) using Google Analytics 4 cookies (_ga, _ga_*).
            </p>
          </div>
        </div>

        <div className="cookie-consent-modal__footer">
          <button type="button" className="cookie-consent-btn cookie-consent-btn--secondary" onClick={onRejectNonEssential}>
            Reject non-essential
          </button>
          <button type="button" className="cookie-consent-btn" onClick={() => onSavePreferences(analyticsEnabled)}>
            Save preferences
          </button>
          <button type="button" className="cookie-consent-btn cookie-consent-btn--primary" onClick={onAcceptAll}>
            Accept all
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CookieConsentBanner() {
  const pathname = usePathname();
  const { isHydrated, status, preferences, isPreferencesOpen, acceptAll, rejectNonEssential, savePreferences, openPreferences, closePreferences } =
    useCookieConsent();

  if (!isHydrated) {
    return null;
  }

  if (isExcludedAnalyticsPath(pathname) || pathname === "/sw-reset") {
    return null;
  }

  if (isPreferencesOpen) {
    return (
      <CookiePreferencesModal
        initialAnalytics={preferences.analytics}
        onAcceptAll={acceptAll}
        onRejectNonEssential={rejectNonEssential}
        onSavePreferences={savePreferences}
        onClose={closePreferences}
      />
    );
  }

  if (status !== "unknown") {
    return null;
  }

  return (
    <aside className="cookie-consent-banner" aria-label="Cookie consent">
      <div className="cookie-consent-banner__inner">
        <div className="cookie-consent-banner__copy">
          <h2>Your privacy preferences</h2>
          <p>
            We use essential storage for site operation and, with your consent, Google Analytics 4 cookies to measure visits and key clicks. See our{" "}
            <Link href="/privacy">Privacy Policy</Link>.
          </p>
        </div>
        <div className="cookie-consent-banner__actions">
          <button type="button" className="cookie-consent-btn cookie-consent-btn--secondary" onClick={rejectNonEssential}>
            Reject non-essential
          </button>
          <button type="button" className="cookie-consent-btn" onClick={openPreferences}>
            Customize
          </button>
          <button type="button" className="cookie-consent-btn cookie-consent-btn--primary" onClick={acceptAll}>
            Accept all
          </button>
        </div>
      </div>
    </aside>
  );
}
