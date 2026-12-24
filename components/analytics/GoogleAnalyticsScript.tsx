"use client";

import { useCookieConsent } from "@/components/consent/CookieConsentProvider";
import { isExcludedAnalyticsPath } from "@/lib/shared/analytics-config";
import { usePathname } from "next/navigation";
import Script from "next/script";

interface GoogleAnalyticsScriptProps {
  readonly measurementId?: string;
  readonly enabled: boolean;
}

export default function GoogleAnalyticsScript({ measurementId, enabled }: Readonly<GoogleAnalyticsScriptProps>) {
  const pathname = usePathname();
  const { preferences } = useCookieConsent();

  if (!enabled || !measurementId || !preferences.analytics || isExcludedAnalyticsPath(pathname)) {
    return null;
  }

  const serializedId = JSON.stringify(measurementId);

  return (
    <>
      <Script id="ga4-gtag-src" src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`} strategy="afterInteractive" />
      <Script id="ga4-gtag-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){window.dataLayer.push(arguments);}
          window.gtag = gtag;
          gtag('consent', 'default', {
            analytics_storage: 'granted',
            ad_storage: 'denied',
            ad_user_data: 'denied',
            ad_personalization: 'denied'
          });
          gtag('js', new Date());
          gtag('config', ${serializedId});
        `}
      </Script>
    </>
  );
}
