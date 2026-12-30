import { expect, it } from "@jest/globals";
import { getSponsorReadiness, sponsorReadinessLabel } from "@/lib/shared/sponsor-readiness";

const record = {
  status: "draft",
  website: "https://example.org",
  logo_url: "https://example.org/logo.png",
  cancelled_at: null,
  contacts: [{ email: "private@example.org", user_id: null }],
};

it("reports readiness without returning contact or profile data", () => {
  expect(getSponsorReadiness(record)).toEqual({ logo: true, website: true, contactConfigured: true, publication: "draft" });
  expect(sponsorReadinessLabel(record)).toBe("Ready for review");
  expect(sponsorReadinessLabel({ ...record, status: "published" })).toBe("Complete");
  expect(sponsorReadinessLabel({ ...record, cancelled_at: "2026-12-30" })).toBe("Cancelled");
});

it("identifies each missing item and recognizes existing linked accounts", () => {
  expect(sponsorReadinessLabel({ ...record, website: " ", logo_url: null, contacts: [] })).toBe("Missing logo, website, contact");
  expect(getSponsorReadiness({ ...record, contacts: [{ email: null, user_id: "assigned" }] }).contactConfigured).toBe(true);
});
