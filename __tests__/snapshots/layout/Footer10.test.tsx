import { afterAll, beforeAll, expect, describe, it, jest } from "@jest/globals";
import { render } from "@testing-library/react";
import Footer10 from "@/components/layout/footer/Footer10";

const SNAPSHOT_DATE = new Date("2026-06-01T12:00:00Z");

describe("Footer10 Component", () => {
  beforeAll(() => {
    jest.useFakeTimers({ now: SNAPSHOT_DATE });
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it("matches snapshot", () => {
    const { container } = render(<Footer10 />);
    expect(container).toMatchSnapshot();
  });
});
