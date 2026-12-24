import { describe, expect, it, jest } from "@jest/globals";
import "@testing-library/jest-dom";
import "@testing-library/jest-dom/jest-globals";
import { render, screen } from "@testing-library/react";

jest.mock("next/navigation", () => ({
  __esModule: true,
  usePathname: jest.fn(() => "/2026"),
}));

describe("Footer8", () => {
  it.each(["/", "/2027", "/2027/", "/2027/sponsorship", "/2027/cfp", "/about-devbcn"])(
    "uses semantic footer, edition-2027 tokens, and compact spacing on %s",
    async (pathname) => {
      const { usePathname } = await import("next/navigation");
      jest.mocked(usePathname).mockReturnValue(pathname);
      const Footer8 = (await import("@/components/layout/footer/Footer8")).default;
      const { container } = render(<Footer8 />);

      const footer = screen.getByRole("contentinfo");
      expect(footer).toHaveClass("footer8-sertion-area", "edition-2027", "footer8-sertion-area--compact");
      expect(container.querySelector('img[src*="layer1.png"]')).not.toBeInTheDocument();
      expect(screen.getByText("Quick Links")).toBeInTheDocument();
      jest.mocked(usePathname).mockReturnValue("/2026");
    }
  );

  it("omits hidden Speakers/Talks on 2027, fixes venue/copyright copy, and preserves 2026 links", async () => {
    const { usePathname } = await import("next/navigation");
    jest.mocked(usePathname).mockReturnValue("/2027");
    const Footer8 = (await import("@/components/layout/footer/Footer8")).default;
    const { unmount } = render(<Footer8 />);

    expect(screen.queryByRole("link", { name: "Speakers" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Talks" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tickets" })).toHaveAttribute("href", "/2027/pricing-plan");
    expect(screen.getByRole("button", { name: "Cookie Preferences" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "World Trade Center, Barcelona" })).toHaveAttribute("href", "/2027/travel");
    expect(screen.getByText(/All Rights Reserved/)).toBeInTheDocument();

    unmount();
    jest.mocked(usePathname).mockReturnValue("/2026");
    render(<Footer8 />);
    expect(screen.getByRole("contentinfo")).not.toHaveClass("edition-2027", "footer8-sertion-area--compact");
    expect(screen.getByRole("link", { name: "Speakers" })).toHaveAttribute("href", "/2026/speakers");
    expect(screen.getByRole("link", { name: "Talks" })).toHaveAttribute("href", "/2026/talks");
  });

  it("renders logo image with explicit dimensions", async () => {
    const Footer8 = (await import("@/components/layout/footer/Footer8")).default;
    render(<Footer8 />);

    const logo = screen.getByRole("img", { name: "devBcn" });
    expect(logo.getAttribute("src")).toContain("devBcn.webp");
    expect(logo).toBeInTheDocument();
    expect(logo.getAttribute("width")).toBe("150");
    expect(logo.getAttribute("height")).toBe("76");
  });

  it.each(["/about-us", "/about-devbcn", "/2026", "/2027/sponsorship"])("omits footer artwork on %s", async (pathname) => {
    const { usePathname } = await import("next/navigation");
    jest.mocked(usePathname).mockReturnValue(pathname);
    const Footer8 = (await import("@/components/layout/footer/Footer8")).default;
    const { container } = render(<Footer8 />);

    expect(container.querySelector(".footer8-sertion-area > img")).not.toBeInTheDocument();
    jest.mocked(usePathname).mockReturnValue("/2026");
  });

  it("renders accessible names for all social links", async () => {
    const Footer8 = (await import("@/components/layout/footer/Footer8")).default;
    render(<Footer8 />);

    for (const label of ["DevBcn on X (Twitter)", "DevBcn on Instagram", "DevBcn on LinkedIn", "DevBcn on Bluesky", "DevBcn on YouTube", "DevBcn on Flickr"]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
  });
});
