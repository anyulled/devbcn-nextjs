import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { render } from "@testing-library/react";

const usePathname = jest.fn();

jest.mock("next/navigation", () => ({
  __esModule: true,
  usePathname: () => usePathname(),
}));

describe("AddClassBody", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.className = "";
    window.history.replaceState(null, "", "/");
    usePathname.mockReturnValue("/");
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("toggles edition-2027 and about-devbcn classes on body based on pathname", async () => {
    const AddClassBody = (await import("@/components/elements/AddClassBody")).default;
    usePathname.mockReturnValue("/");
    const { rerender } = render(<AddClassBody />);
    expect(document.body).toHaveClass("homepage8-body", "edition-2027");
    expect(document.body).not.toHaveClass("about-devbcn");

    usePathname.mockReturnValue("/2027/sponsorship");
    rerender(<AddClassBody />);
    expect(document.body).toHaveClass("edition-2027");

    usePathname.mockReturnValue("/about-devbcn");
    rerender(<AddClassBody />);
    expect(document.body).not.toHaveClass("edition-2027");
    expect(document.body).toHaveClass("about-devbcn");

    usePathname.mockReturnValue("/about-us");
    rerender(<AddClassBody />);
    expect(document.body).not.toHaveClass("edition-2027");
    expect(document.body).not.toHaveClass("about-devbcn");
  });

  it("uses instant scroll when prefers-reduced-motion is reduced and skips scrolling on hash URLs", async () => {
    const scrollTo = jest.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    jest.mocked(window.matchMedia).mockImplementation(
      (query) =>
        ({
          matches: query === "(prefers-reduced-motion: reduce)",
          media: query,
          onchange: null,
          addListener: jest.fn(),
          removeListener: jest.fn(),
          addEventListener: jest.fn(),
          removeEventListener: jest.fn(),
          dispatchEvent: jest.fn(),
        }) as unknown as MediaQueryList
    );

    const AddClassBody = (await import("@/components/elements/AddClassBody")).default;
    const { rerender } = render(<AddClassBody />);
    jest.runAllTimers();
    expect(scrollTo.mock.calls).toEqual([[{ top: 0, left: 0, behavior: "instant" }]]);

    scrollTo.mockClear();
    window.history.replaceState(null, "", "/#sponsors");
    usePathname.mockReturnValue("/2027");
    rerender(<AddClassBody />);
    jest.runAllTimers();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
