import { describe, expect, it, jest } from "@jest/globals";
import { render, screen, within } from "@testing-library/react";
import { aboutPillars } from "@/config/about/aboutDevbcn2027";
import { getAvailableEditions } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { pastEditionFigures } from "@/config/past-edition-figures";

jest.mock("@/components/slider/LazyBrandSlider", () => ({
  __esModule: true,
  default: () => <div data-testid="brand-slider" />,
}));

const loadPage = () => import("@/app/(global)/about-devbcn/page");

describe("about-devbcn page", () => {
  it("describes the conference and upcoming 2027 edition cleanly in metadata", async () => {
    const { metadata } = await loadPage();

    expect(metadata.title).toBe("About DevBcn");
    expect(metadata.description).toContain(edition2027.theme);
    expect(metadata.description).toContain("6-7 July 2027");
    expect(metadata.description).toContain(edition2027.venue.name);
    expect(metadata.description).not.toContain("[object Object]");
  });

  it("renders past edition figures, valid pillar links, edition archive links, and removes /event-single links", async () => {
    const { default: AboutPage } = await loadPage();
    const { container } = render(<AboutPage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Barcelona’s developer conference.");
    expect(container.querySelector('a[href="/event-single"]')).toBeNull();

    pastEditionFigures.forEach(({ value, label }) => {
      expect(screen.getByText(value)).toBeInTheDocument();
      expect(screen.getByText(label)).toBeInTheDocument();
    });

    aboutPillars.forEach(({ title, linkLabel, href }) => {
      expect(screen.getByRole("heading", { level: 3, name: title })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: linkLabel })).toHaveAttribute("href", href);
    });

    const editionsRegion = screen.getByRole("region", { name: "Every edition of DevBcn" });
    getAvailableEditions().forEach((year) => {
      const linkName = year === edition2027.edition ? `DevBcn ${year} Current` : `DevBcn ${year}`;
      expect(within(editionsRegion).getByRole("link", { name: linkName })).toHaveAttribute("href", `/${year}`);
    });

    expect(screen.getAllByRole("link", { name: /See ticket prices/i })[0]).toHaveAttribute("href", "/2027/pricing-plan");
    expect(screen.getByRole("link", { name: /Explore sponsorship/i })).toHaveAttribute("href", "/2027/sponsorship");
    expect(screen.getByRole("link", { name: /Meet the team/i })).toHaveAttribute("href", "/about-us");
    expect(screen.getAllByRole("link", { name: /Explore DevBcn 2027/i })[0]).toHaveAttribute("href", "/2027");
  });
});
