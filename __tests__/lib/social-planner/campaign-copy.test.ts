import { describe, expect, it } from "@jest/globals";
import { isValidCampaignCopy } from "@/lib/social-planner/campaign-copy";

describe("campaign copy policy", () => {
  it.each(["370€", "EUR 370", "370 euros", "＄370", "370EUR"])("blocks monetary ticket copy containing %s", (amount) => {
    expect(isValidCampaignCopy("ticket", `Book now for ${amount}`)).toBe(false);
  });

  it("allows ticket countdowns and discounts while keeping CFP date based", () => {
    expect(isValidCampaignCopy("ticket", "3 days left. Save 15% compared with Regular.")).toBe(true);
    expect(isValidCampaignCopy("cfp", "3 days left to submit!")).toBe(false);
    expect(isValidCampaignCopy("cfp", "Final call for talks. Submit before March 1.")).toBe(true);
  });
});
