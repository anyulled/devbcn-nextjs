import { describe, expect, it } from "@jest/globals";
import { formatPhaseDay, getTicketPhaseStatuses } from "@/components/sections/pricingPlan2027/ticketPhases";
import { edition2027 } from "@/config/editions/2027";

const { categories } = edition2027.tickets;
const firstPhase = categories[0];
const secondPhase = categories[1];
const lastPhase = categories[categories.length - 1];

describe("2027 ticket phases", () => {
  it("highlights nothing until the clock is known, so server and client markup match", () => {
    expect(getTicketPhaseStatuses(categories, null)).toEqual(categories.map(() => "upcoming"));
  });

  it("points at the first phase before sales open", () => {
    const statuses = getTicketPhaseStatuses(categories, firstPhase.startDate.getTime() - 1);

    expect(statuses[0]).toBe("next");
    expect(statuses.slice(1).every((status) => status === "upcoming")).toBe(true);
  });

  it("marks the phase on sale and the ones that have ended", () => {
    const statuses = getTicketPhaseStatuses(categories, secondPhase.startDate.getTime());

    expect(statuses.slice(0, 3)).toEqual(["past", "current", "upcoming"]);
    expect(statuses.filter((status) => status === "current")).toHaveLength(1);
  });

  it("treats the last second of a phase as part of it", () => {
    expect(getTicketPhaseStatuses(categories, firstPhase.endDate.getTime())[0]).toBe("current");
  });

  it("marks every phase as ended once sales close", () => {
    expect(getTicketPhaseStatuses(categories, lastPhase.endDate.getTime() + 1).every((status) => status === "past")).toBe(true);
  });

  it("shows phase end dates on the day written in the config", () => {
    expect(formatPhaseDay(lastPhase.endDate)).toBe("30 Jun");
    expect(formatPhaseDay(secondPhase.startDate)).toBe("1 Mar");
  });
});
