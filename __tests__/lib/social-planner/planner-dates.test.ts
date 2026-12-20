/** @jest-environment node */

import { describe, expect, it } from "@jest/globals";

import { edition2027 } from "@/config/editions/2027";
import { isoToMadridLocalInput, madridLocalInputToUtcIso } from "@/lib/shared/madrid-time";
import {
  buildGeneralLookaheadDates,
  buildWeekdayWindow,
  collectEditionMilestones,
  isWeekdayCalendarDate,
  madridSlotToUtcIso,
  normalizeTicketSlug,
  toEditionCalendarDate,
} from "@/lib/social-planner/planner-dates";

describe("planner calendar dates and milestone math", () => {
  it("strips times on 2027 summer +01:00 dates without +1 day CEST drift", () => {
    const lateCategory = edition2027.tickets.categories.find((cat) => cat.name === "Late");
    const lastMinute = edition2027.tickets.categories.find((cat) => cat.name === "Last Minute");
    const superLast = edition2027.tickets.categories.find((cat) => cat.name === "Super Last Minute");

    expect(lateCategory ? toEditionCalendarDate(lateCategory.endDate) : null).toBe("2027-05-14");
    expect(lastMinute ? toEditionCalendarDate(lastMinute.endDate) : null).toBe("2027-05-31");
    expect(superLast ? toEditionCalendarDate(superLast.endDate) : null).toBe("2027-06-30");
    expect(normalizeTicketSlug("Super Last Minute!")).toBe("super-last-minute");
  });

  it("converts Madrid slot times to UTC across winter CET and summer CEST", () => {
    expect(madridSlotToUtcIso("2027-02-01", "10:00")).toBe("2027-02-01T09:00:00.000Z");
    expect(madridSlotToUtcIso("2027-06-15", "10:00")).toBe("2027-06-15T08:00:00.000Z");
  });

  it("refines Madrid wall times accurately across autumn DST transition", () => {
    const utcIso = madridLocalInputToUtcIso("2027-10-31T01:30");
    expect(utcIso).toBe("2027-10-30T23:30:00.000Z");
    expect(isoToMadridLocalInput(utcIso ?? "")).toBe("2027-10-31T01:30");
  });

  it("builds weekday windows and moves weekend milestones to actionable weekdays", () => {
    const windowAroundBlindEnd = buildWeekdayWindow("2027-02-24", 7);
    expect(windowAroundBlindEnd).toEqual(["2027-02-24", "2027-02-25", "2027-02-26", "2027-03-01", "2027-03-02"]);
    expect(buildGeneralLookaheadDates("2027-02-24", 2)).toEqual(["2027-02-24", "2027-02-25"]);
    expect(isWeekdayCalendarDate("2027-02-27")).toBe(false);
    expect(isWeekdayCalendarDate("2027-02-28")).toBe(false);

    const milestones = collectEditionMilestones("2027", "2027-02-24", windowAroundBlindEnd);
    const keys = milestones.map((item) => item.triggerKey);

    expect(keys).toContain("2027:ticket:blind:countdown-2d");
    expect(keys).not.toContain("2027:ticket:blind:countdown-1d");
    expect(keys).toContain("2027:ticket:blind:countdown-3d");
    expect(keys).toContain("2027:ticket:early-bird:launch");
    expect(keys).toContain("2027:cfp:end");
    expect(keys.filter((key) => key.startsWith("2027:cfp:end-")).length).toBe(0);

    const blind = milestones.find((item) => item.triggerKey === "2027:ticket:blind:countdown-2d");
    expect(blind?.factsSnapshot).toMatchObject({
      nextCategoryName: "Early Bird",
      savingsPercent: 18,
      priceIncreasePercent: 23,
    });
    expect(blind?.factsSnapshot).not.toHaveProperty("price");

    const earlyBirdEnd = collectEditionMilestones("2027", "2027-03-31", ["2027-03-31"]);
    expect(earlyBirdEnd.map((item) => item.triggerKey)).toContain("2027:ticket:early-bird:countdown-0d");
  });
});
