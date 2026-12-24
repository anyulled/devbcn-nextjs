"use client";

import { syncAnalyticsConsent } from "@/lib/shared/analytics";
import { type ConsentPreferences, type ConsentStatus, readStoredConsent, writeStoredConsent } from "@/lib/shared/consent";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";

interface CookieConsentContextValue {
  readonly isHydrated: boolean;
  readonly status: ConsentStatus;
  readonly preferences: ConsentPreferences;
  readonly isPreferencesOpen: boolean;
  readonly acceptAll: () => void;
  readonly rejectNonEssential: () => void;
  readonly savePreferences: (analytics: boolean) => void;
  readonly openPreferences: () => void;
  readonly closePreferences: () => void;
}

const DEFAULT_PREFERENCES: ConsentPreferences = {
  necessary: true,
  analytics: false,
};

function noop(): void {}

const DEFAULT_CONTEXT_VALUE: CookieConsentContextValue = {
  isHydrated: false,
  status: "unknown",
  preferences: DEFAULT_PREFERENCES,
  isPreferencesOpen: false,
  acceptAll: noop,
  rejectNonEssential: noop,
  savePreferences: noop,
  openPreferences: noop,
  closePreferences: noop,
};

const CookieConsentContext = createContext<CookieConsentContextValue>(DEFAULT_CONTEXT_VALUE);

export function CookieConsentProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [isHydrated, setIsHydrated] = useState(false);
  const [status, setStatus] = useState<ConsentStatus>("unknown");
  const [preferences, setPreferences] = useState<ConsentPreferences>(DEFAULT_PREFERENCES);
  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);

  useEffect(() => {
    const stored = readStoredConsent();
    if (stored) {
      setStatus("decided");
      setPreferences({ necessary: true, analytics: stored.analytics });
      syncAnalyticsConsent(stored.analytics);
    } else {
      syncAnalyticsConsent(false);
    }
    setIsHydrated(true);
  }, []);

  const persistChoice = useCallback((analytics: boolean) => {
    writeStoredConsent(analytics);
    setPreferences({ necessary: true, analytics });
    setStatus("decided");
    setIsPreferencesOpen(false);
    syncAnalyticsConsent(analytics);
  }, []);

  const acceptAll = useCallback(() => {
    persistChoice(true);
  }, [persistChoice]);

  const rejectNonEssential = useCallback(() => {
    persistChoice(false);
  }, [persistChoice]);

  const savePreferences = useCallback(
    (analytics: boolean) => {
      persistChoice(analytics);
    },
    [persistChoice]
  );

  const openPreferences = useCallback(() => {
    setIsPreferencesOpen(true);
  }, []);

  const closePreferences = useCallback(() => {
    setIsPreferencesOpen(false);
  }, []);

  const value = useMemo<CookieConsentContextValue>(
    () => ({
      isHydrated,
      status,
      preferences,
      isPreferencesOpen,
      acceptAll,
      rejectNonEssential,
      savePreferences,
      openPreferences,
      closePreferences,
    }),
    [isHydrated, status, preferences, isPreferencesOpen, acceptAll, rejectNonEssential, savePreferences, openPreferences, closePreferences]
  );

  return <CookieConsentContext.Provider value={value}>{children}</CookieConsentContext.Provider>;
}

export function useCookieConsent(): CookieConsentContextValue {
  return useContext(CookieConsentContext);
}
