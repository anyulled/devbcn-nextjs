import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { writeStoredConsent } from "@/lib/shared/consent";

const mockUsePathname = jest.fn<() => string>();

jest.mock("next/navigation", () => ({
  __esModule: true,
  usePathname: () => mockUsePathname(),
}));

jest.mock("next/script", () => ({
  __esModule: true,
  default: ({ id, src, children }: { id?: string; src?: string; children?: ReactNode }) => (
    <div data-testid={id} data-src={src}>
      {children}
    </div>
  ),
}));

async function renderGaScript(enabled: boolean, measurementId?: string) {
  const { default: GoogleAnalyticsScript } = await import("@/components/analytics/GoogleAnalyticsScript");
  const { CookieConsentProvider } = await import("@/components/consent/CookieConsentProvider");

  return render(
    <CookieConsentProvider>
      <GoogleAnalyticsScript enabled={enabled} measurementId={measurementId} />
    </CookieConsentProvider>
  );
}

describe("GoogleAnalyticsScript", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockUsePathname.mockReturnValue("/2027");
  });

  it("does not render Google Analytics scripts before consent is granted", async () => {
    await renderGaScript(true, "G-0BG1LNPT11");

    expect(screen.queryByTestId("ga4-gtag-src")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ga4-gtag-init")).not.toBeInTheDocument();
  });

  it("renders Google Analytics scripts only after analytics consent is granted on public routes", async () => {
    writeStoredConsent(true);

    await renderGaScript(true, "G-0BG1LNPT11");

    const srcScript = screen.getByTestId("ga4-gtag-src");
    const initScript = screen.getByTestId("ga4-gtag-init");
    expect(srcScript).toHaveAttribute("data-src", "https://www.googletagmanager.com/gtag/js?id=G-0BG1LNPT11");
    expect(initScript.textContent).toContain("G-0BG1LNPT11");
    expect(initScript.textContent).toContain("analytics_storage: 'granted'");
  });

  it("does not render scripts when disabled or on excluded portal paths", async () => {
    writeStoredConsent(true);

    await renderGaScript(false, "G-0BG1LNPT11");
    expect(screen.queryByTestId("ga4-gtag-src")).not.toBeInTheDocument();

    mockUsePathname.mockReturnValue("/admin");
    await renderGaScript(true, "G-0BG1LNPT11");
    expect(screen.queryByTestId("ga4-gtag-src")).not.toBeInTheDocument();
  });
});
