import { describe, expect, it } from "@jest/globals";
import { formatCfpDate, formatCfpShortDate, getCfpCountdown, getCfpWindowState, getLastFullCfpDay } from "@/components/sections/cfp2027/cfpWindow";

const startDay = new Date("2027-01-01T00:00:00+01:00");
const endDay = new Date("2027-03-01T00:00:00+01:00");

describe("cfpWindow", () => {
  it("returns null before hydration so server and client markup match", () => {
    expect(getCfpWindowState(startDay, endDay, null)).toBeNull();
  });

  it("transitions cleanly across before, open, and exclusive closed boundaries", () => {
    expect(getCfpWindowState(startDay, endDay, startDay.getTime() - 1)).toBe("before");
    expect(getCfpWindowState(startDay, endDay, startDay.getTime())).toBe("open");
    expect(getCfpWindowState(startDay, endDay, endDay.getTime() - 1)).toBe("open");
    expect(getCfpWindowState(startDay, endDay, endDay.getTime())).toBe("closed");
    expect(getCfpWindowState(startDay, endDay, endDay.getTime() + 1)).toBe("closed");
  });

  it("computes remaining days, hours, and minutes and clamps past targets to zero", () => {
    const twoDaysThreeHoursFiveMins = ((2 * 24 + 3) * 60 + 5) * 60_000;
    expect(getCfpCountdown(endDay, endDay.getTime() - twoDaysThreeHoursFiveMins)).toEqual({
      days: 2,
      hours: 3,
      minutes: 5,
    });
    expect(getCfpCountdown(endDay, endDay.getTime() + 60_000)).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
    });
  });

  it("formats fixed-offset dates and the last full day in the conference time zone", () => {
    const lastFullDay = getLastFullCfpDay(endDay);
    expect(formatCfpDate(startDay)).toBe("1 January 2027");
    expect(formatCfpDate(endDay)).toBe("1 March 2027");
    expect(formatCfpDate(lastFullDay)).toBe("28 February 2027");
    expect(formatCfpShortDate(startDay)).toBe("1 Jan");
    expect(formatCfpShortDate(endDay)).toBe("1 Mar");
    expect(formatCfpShortDate(lastFullDay)).toBe("28 Feb");
  });
});
