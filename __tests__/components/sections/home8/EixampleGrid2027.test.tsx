import { describe, expect, it } from "@jest/globals";
import { render } from "@testing-library/react";
import EixampleGrid2027, { EIXAMPLE_ROUTES } from "@/components/sections/home8/EixampleGrid2027";

describe("EixampleGrid2027", () => {
  it("renders a decorative map hidden from assistive technology", () => {
    const { container } = render(<EixampleGrid2027 />);
    const svg = container.querySelector("svg.eixample-2027");

    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
  });

  it("draws a trace and an animated packet for every route", () => {
    const { container } = render(<EixampleGrid2027 />);

    expect(container.querySelectorAll(".eixample-2027__route")).toHaveLength(EIXAMPLE_ROUTES.length);
    expect(container.querySelectorAll(".eixample-2027__trace")).toHaveLength(EIXAMPLE_ROUTES.length);
    expect(container.querySelectorAll(".eixample-2027__packet:not(.eixample-2027__packet--glow)")).toHaveLength(EIXAMPLE_ROUTES.length);
  });

  it("ends every route at the venue intersection", () => {
    EIXAMPLE_ROUTES.forEach(({ d }) => {
      expect(d).toMatch(/V -160$/);
    });
  });
});
