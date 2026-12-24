"use client";

import { useCookieConsent } from "./CookieConsentProvider";

interface CookiePreferencesButtonProps {
  readonly className?: string;
  readonly label?: string;
}

export default function CookiePreferencesButton({ className, label = "Cookie Preferences" }: Readonly<CookiePreferencesButtonProps>) {
  const { openPreferences } = useCookieConsent();

  return (
    <button type="button" className={className} onClick={openPreferences}>
      {label}
    </button>
  );
}
