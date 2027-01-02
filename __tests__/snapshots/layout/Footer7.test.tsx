import { afterAll, beforeAll, expect, describe, it, jest } from "@jest/globals";
import { render } from "@testing-library/react";
import Footer7 from "@/components/layout/footer/Footer7";

const SNAPSHOT_DATE = new Date("2026-06-01T12:00:00Z");

describe("Footer7 Component", () => {
  beforeAll(() => {
    jest.useFakeTimers({ now: SNAPSHOT_DATE });
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it("matches snapshot", () => {
    const { container } = render(<Footer7 />);
    expect(container).toMatchSnapshot();
  });
});
