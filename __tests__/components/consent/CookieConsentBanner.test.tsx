import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import { CONSENT_STORAGE_KEY } from "@/lib/shared/consent";

const mockUsePathname = jest.fn<() => string>();
const syncAnalyticsConsent = jest.fn<(granted: boolean) => void>();

jest.mock("next/navigation", () => ({
  __esModule: true,
  usePathname: () => mockUsePathname(),
}));

jest.mock("@/lib/shared/analytics", () => ({
  __esModule: true,
  syncAnalyticsConsent: (granted: boolean) => syncAnalyticsConsent(granted),
}));

async function renderConsentUi() {
  const { default: CookieConsentBanner } = await import("@/components/consent/CookieConsentBanner");
  const { CookieConsentProvider } = await import("@/components/consent/CookieConsentProvider");
  const { default: CookiePreferencesButton } = await import("@/components/consent/CookiePreferencesButton");

  return render(
    <CookieConsentProvider>
      <CookieConsentBanner />
      <CookiePreferencesButton />
    </CookieConsentProvider>
  );
}

describe("CookieConsentBanner", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockUsePathname.mockReturnValue("/2027");
    syncAnalyticsConsent.mockClear();
  });

  it("renders equal-prominence choices when consent has not been decided", async () => {
    await renderConsentUi();

    expect(screen.getByRole("complementary", { name: "Cookie consent" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept all" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject non-essential" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Customize" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
    expect(syncAnalyticsConsent).toHaveBeenCalledWith(false);
  });

  it("persists acceptance and hides the banner", async () => {
    await renderConsentUi();

    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));

    expect(screen.queryByRole("complementary", { name: "Cookie consent" })).not.toBeInTheDocument();
    expect(syncAnalyticsConsent).toHaveBeenLastCalledWith(true);
    const saved = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    expect(saved).toContain('"analytics":true');
  });

  it("persists rejection of non-essential cookies", async () => {
    await renderConsentUi();

    fireEvent.click(screen.getByRole("button", { name: "Reject non-essential" }));

    expect(screen.queryByRole("complementary", { name: "Cookie consent" })).not.toBeInTheDocument();
    expect(syncAnalyticsConsent).toHaveBeenLastCalledWith(false);
    const saved = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    expect(saved).toContain('"analytics":false');
  });

  it("opens the customize dialog, supports toggle + save, Escape close, and reopening via CookiePreferencesButton", async () => {
    await renderConsentUi();

    fireEvent.click(screen.getByRole("button", { name: "Customize" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();

    const toggle = screen.getByRole("checkbox", { name: /Analytics \(Google Analytics 4\)/i });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(syncAnalyticsConsent).toHaveBeenLastCalledWith(true);

    fireEvent.click(screen.getByRole("button", { name: "Cookie Preferences" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Analytics \(Google Analytics 4\)/i })).toBeChecked();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not render banner on excluded internal portal routes", async () => {
    mockUsePathname.mockReturnValue("/admin/social-planner");
    await renderConsentUi();

    expect(screen.queryByRole("complementary", { name: "Cookie consent" })).not.toBeInTheDocument();

    mockUsePathname.mockReturnValue("/scanner");
    await renderConsentUi();
    expect(screen.queryByRole("complementary", { name: "Cookie consent" })).not.toBeInTheDocument();
  });
});
