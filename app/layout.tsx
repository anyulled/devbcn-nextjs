import ClientLayout from "@/components/layout/ClientLayout";
import ConferenceWebMcp from "@/components/agents/ConferenceWebMcp";
import GoogleAnalyticsScript from "@/components/analytics/GoogleAnalyticsScript";
import CookieConsentBanner from "@/components/consent/CookieConsentBanner";
import { CookieConsentProvider } from "@/components/consent/CookieConsentProvider";
import { getGaMeasurementId, shouldEnableGoogleAnalytics, shouldEnableVercelTelemetry } from "@/lib/shared/analytics-config";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import { Figtree, Space_Grotesk } from "next/font/google";
import { Suspense } from "react";
import { edition2027FontClasses } from "./2027/fonts";

const figtree = Figtree({
  subsets: ["latin"],
  variable: "--figtree",
  display: "swap",
  preload: false,
});
const grotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--grotesk",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: {
    default: "DevBcn - Barcelona Developers' Conference",
    template: "%s | DevBcn",
  },
  description: "The Biggest Developer conference in Barcelona. Join hundreds of developers for cutting-edge talks, workshops, and networking.",
  keywords: [
    "conference",
    "barcelona",
    "frontend",
    "backend",
    "java",
    "agile",
    "kubernetes",
    "leadership",
    "AI",
    "ML",
    "machine learning",
    "artificial intelligence",
    "cloud",
    "security",
    "frontend development",
    "backend development",
    "jvm",
    "kotlin",
    "DevOps",
    "developer conference",
    "tech conference",
    "software development",
  ],
  openGraph: {
    type: "website",
    locale: "en_GB",
    url: "https://www.devbcn.com",
    siteName: "devbcn.com",
    title: "DevBcn - Barcelona Developers' Conference",
    description: "The Biggest Developer conference in Barcelona",
    images: [
      {
        url: "/assets/img/logo/logo.png",
        width: 1200,
        height: 630,
        alt: "DevBcn - Barcelona Developers Conference",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@dev_bcn",
    creator: "@dev_bcn",
    title: "DevBcn - Barcelona Developers' Conference",
    description: "The Biggest Developer conference in Barcelona",
    images: ["/assets/img/logo/logo.png"],
  },
  metadataBase: new URL("https://www.devbcn.com"),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const vercelTelemetryEnabled = shouldEnableVercelTelemetry();
  const googleAnalyticsEnabled = shouldEnableGoogleAnalytics();
  const gaMeasurementId = getGaMeasurementId();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Resource Hints */}
        <link rel="dns-prefetch" href="https://cdn.jsdelivr.net" />
        <meta name="google-site-verification" content="LNQXre5kOuyrkwaHjRRuLOzesEtCyoYisEXYwhi3ENY" />

        {/* PWA Meta Tags */}
        <meta name="application-name" content="DevBcn" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="DevBcn" />
        <meta name="format-detection" content="telephone=no" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="theme-color" content="#007bff" />
        <link rel="apple-touch-icon" href="/assets/img/icons/apple-touch-icon.png" />
      </head>
      <body className={`${figtree.variable} ${grotesk.variable} ${edition2027FontClasses} homepage8-body`}>
        <ConferenceWebMcp />
        <CookieConsentProvider>
          <ClientLayout>{children}</ClientLayout>
          <Suspense fallback={null}>
            <CookieConsentBanner />
            <GoogleAnalyticsScript enabled={googleAnalyticsEnabled} measurementId={gaMeasurementId} />
          </Suspense>
        </CookieConsentProvider>
        {vercelTelemetryEnabled ? (
          <>
            <SpeedInsights />
            <Analytics />
          </>
        ) : null}
      </body>
    </html>
  );
}
