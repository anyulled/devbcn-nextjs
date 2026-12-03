import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { render, screen, waitFor } from "@testing-library/react";

const aosInit = jest.fn();
const aosRefreshHard = jest.fn();
const usePathname = jest.fn();

jest.mock("next/navigation", () => ({
  usePathname: () => usePathname(),
}));

jest.mock("aos", () => ({
  __esModule: true,
  default: { init: aosInit, refreshHard: aosRefreshHard },
}));

jest.mock("@/components/elements/AddClassBody", () => ({
  __esModule: true,
  default: () => <div data-testid="add-class-body" />,
}));

jest.mock("@/components/elements/BackToTop", () => ({
  __esModule: true,
  default: ({ target }: { target: string }) => <div data-testid="back-to-top" data-target={target} />,
}));

jest.mock("@/components/layout/footer/Footer8", () => ({
  __esModule: true,
  default: () => <div data-testid="footer-8" />,
}));

describe("ClientLayout", () => {
  beforeEach(() => {
    aosInit.mockClear();
    aosRefreshHard.mockClear();
    usePathname.mockReturnValue("/");
  });

  it("renders children directly and skips AOS when no [data-aos] element is present", async () => {
    const ClientLayout = (await import("@/components/layout/ClientLayout")).default;
    render(
      <ClientLayout>
        <div data-testid="child" />
      </ClientLayout>
    );

    expect(screen.getByTestId("add-class-body")).toBeInTheDocument();
    expect(screen.getByTestId("child")).toBeInTheDocument();
    expect(screen.getByTestId("footer-8")).toBeInTheDocument();
    expect(screen.getByTestId("back-to-top")).toHaveAttribute("data-target", "#top");
    expect(aosInit).not.toHaveBeenCalled();
  });

  it("initializes AOS when a [data-aos] element is present", async () => {
    const ClientLayout = (await import("@/components/layout/ClientLayout")).default;
    render(
      <ClientLayout>
        <div data-testid="aos-child" data-aos="fade-up" />
      </ClientLayout>
    );

    await waitFor(() => {
      expect(aosInit).toHaveBeenCalledTimes(1);
    });
  });

  it("initializes AOS after client navigation to a route with [data-aos] markup, then refreshes it on later routes", async () => {
    const ClientLayout = (await import("@/components/layout/ClientLayout")).default;
    const { rerender } = render(
      <ClientLayout>
        <div data-testid="plain-page" />
      </ClientLayout>
    );
    expect(aosInit).not.toHaveBeenCalled();

    usePathname.mockReturnValue("/2026");
    rerender(
      <ClientLayout>
        <div data-aos="fade-up" />
      </ClientLayout>
    );
    await waitFor(() => {
      expect(aosInit).toHaveBeenCalledTimes(1);
    });

    usePathname.mockReturnValue("/2025");
    rerender(
      <ClientLayout>
        <div data-aos="fade-left" />
      </ClientLayout>
    );
    await waitFor(() => {
      expect(aosRefreshHard).toHaveBeenCalledTimes(1);
    });
    expect(aosInit).toHaveBeenCalledTimes(1);
  });
});
