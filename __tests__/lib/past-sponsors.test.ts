import { describe, expect, it } from "@jest/globals";
import type { Sponsors } from "@/config/editions/types";
import { getStaticPastSponsors, mergePastFeaturedSponsors } from "@/lib/shared/past-sponsors";

const emptySponsors: Sponsors = {
  top: null,
  premium: null,
  regular: null,
  communities: null,
  basic: null,
  media_partners: null,
  supporters: null,
};

describe("mergePastFeaturedSponsors", () => {
  it("merges Supabase top and premium sponsors like AWS without duplicating existing entries", () => {
    const baseline = getStaticPastSponsors();
    expect(baseline.some((sponsor) => sponsor.name === "AWS")).toBe(false);

    const merged = mergePastFeaturedSponsors([
      {
        ...emptySponsors,
        top: [{ name: "AWS", website: "https://aws.amazon.com/", image: "https://example.com/aws.svg" }],
        premium: [{ name: "Revolut", website: "https://www.revolut.com/", image: "https://example.com/revolut-latest.png" }],
        regular: [{ name: "Regular Only", website: "https://example.com", image: "/regular.png" }],
      },
    ]);

    expect(merged.filter((sponsor) => sponsor.name === "Revolut")).toHaveLength(1);
    expect(merged.find((sponsor) => sponsor.name === "Revolut")?.image).toBe("https://example.com/revolut-latest.png");
    expect(merged.find((sponsor) => sponsor.name === "AWS")).toEqual({
      name: "AWS",
      website: "https://aws.amazon.com/",
      image: "https://example.com/aws.svg",
    });
    expect(merged.some((sponsor) => sponsor.name === "Regular Only")).toBe(false);
  });
});
