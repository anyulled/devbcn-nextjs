import { describe, expect, it } from "@jest/globals";

import { isValidCampaignCopy } from "@/lib/social-planner/campaign-copy";

describe("social planner editorial policy", () => {
  it.each([
    "Blind tickets (300 €) are now open.",
    "DevBcn—The Agentic Edition",
    "Get tickets at https://devbcn.com/tickets and submit a talk at https://devbcn.com/cfp.",
  ])("blocks invalid general copy: %s", (copy) => {
    expect(isValidCampaignCopy("general", copy)).toBe(false);
  });

  it("allows a ticket percentage and one destination", () => {
    expect(isValidCampaignCopy("ticket", "Save 40% compared with Regular tickets. Get yours at https://devbcn.com/2027/pricing-plan")).toBe(true);
  });
});
