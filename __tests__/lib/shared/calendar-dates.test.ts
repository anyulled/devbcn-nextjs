import { describe, expect, it } from "@jest/globals";

import {
  buildCalendarGridDates,
  formatCalendarPeriodLabel,
  getMondayOfWeek,
  getVisibleYearMonths,
  isWeekendDate,
  shiftCalendarAnchor,
} from "@/lib/shared/calendar-dates";

describe("calendar-dates", () => {
  it("resolves Monday of the week for weekday and Sunday dates", () => {
    expect(getMondayOfWeek("2027-03-01")).toBe("2027-03-01");
    expect(getMondayOfWeek("2027-03-03")).toBe("2027-03-01");
    expect(getMondayOfWeek("2027-03-07")).toBe("2027-03-01");
    expect(getMondayOfWeek("2027-02-28")).toBe("2027-02-22");
  });

  it("identifies Saturday and Sunday as weekend dates", () => {
    expect(isWeekendDate("2027-03-05")).toBe(false);
    expect(isWeekendDate("2027-03-06")).toBe(true);
    expect(isWeekendDate("2027-03-07")).toBe(true);
    expect(isWeekendDate("2027-03-08")).toBe(false);
  });

  it("builds 7, 14, and 42 day Mon-Sun grids", () => {
    const weekly = buildCalendarGridDates("2027-03-04", "weekly");
    expect(weekly).toHaveLength(7);
    expect(weekly[0]).toBe("2027-03-01");
    expect(weekly[6]).toBe("2027-03-07");

    const biweekly = buildCalendarGridDates("2027-03-04", "biweekly");
    expect(biweekly).toHaveLength(14);
    expect(biweekly[0]).toBe("2027-03-01");
    expect(biweekly[13]).toBe("2027-03-14");

    const monthly = buildCalendarGridDates("2027-02-15", "monthly");
    expect(monthly).toHaveLength(42);
    expect(monthly[0]).toBe("2027-02-01");
    expect(monthly[41]).toBe("2027-03-14");
  });

  it("shifts anchors forward and backward for each range", () => {
    expect(shiftCalendarAnchor("2027-03-01", "weekly", 1)).toBe("2027-03-08");
    expect(shiftCalendarAnchor("2027-03-01", "weekly", -1)).toBe("2027-02-22");
    expect(shiftCalendarAnchor("2027-03-01", "biweekly", 1)).toBe("2027-03-15");
    expect(shiftCalendarAnchor("2027-03-01", "biweekly", -1)).toBe("2027-02-15");
    expect(shiftCalendarAnchor("2027-03-15", "monthly", 1)).toBe("2027-04-01");
    expect(shiftCalendarAnchor("2027-03-15", "monthly", -1)).toBe("2027-02-01");
  });

  it("extracts sorted unique year-months and formats period labels", () => {
    const monthly = buildCalendarGridDates("2027-02-15", "monthly");
    expect(getVisibleYearMonths(monthly)).toEqual(["2027-02", "2027-03"]);
    expect(formatCalendarPeriodLabel("2027-02-15", "monthly", monthly)).toBe("February 2027");

    const weekly = buildCalendarGridDates("2027-03-04", "weekly");
    expect(formatCalendarPeriodLabel("2027-03-04", "weekly", weekly)).toBe("Mar 1 – Mar 7, 2027");
    expect(formatCalendarPeriodLabel("2027-03-04", "weekly", [])).toBe("2027-03-04");
  });
});
