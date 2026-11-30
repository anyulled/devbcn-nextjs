import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { render } from "@testing-library/react";

const usePathname = jest.fn();

jest.mock("next/navigation", () => ({
  __esModule: true,
  usePathname: () => usePathname(),
}));

describe("AddClassBody", () => {
  beforeEach(() => {
    document.body.className = "";
    usePathname.mockReturnValue("/");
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
});
