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
  it("includes top, premium, and regular sponsors while excluding lower tiers", () => {
    const baseline = getStaticPastSponsors();
    expect(baseline.some((sponsor) => sponsor.name === "AWS")).toBe(false);
    expect(baseline.some((sponsor) => sponsor.name === "JetBrains")).toBe(true);
    expect(baseline.filter((sponsor) => sponsor.name.toLowerCase().includes("allianz"))).toHaveLength(1);
    expect(baseline.filter((sponsor) => sponsor.name.toLowerCase().includes("capitol"))).toHaveLength(1);

    const merged = mergePastFeaturedSponsors([
      {
        ...emptySponsors,
        top: [{ name: "AWS", website: "https://aws.amazon.com/", image: "https://example.com/aws.svg" }],
        premium: [{ name: "Revolut", website: "https://www.revolut.com/", image: "https://example.com/revolut-latest.png" }],
        regular: [
          { name: "GK", website: "https://www.gk-software.com/us/about/about-gk", image: "https://example.com/gk.png" },
          { name: "Capitole", website: "https://capitole-consulting.com/", image: "https://example.com/capitole-latest.png" },
          { name: "Allianz Technology", website: "https://tech.allianz.com/en.html", image: "https://example.com/allianz-latest.png" },
        ],
        basic: [{ name: "Basic Only", website: "https://basic.example.com", image: "/basic.png" }],
      },
    ]);

    expect(merged.filter((sponsor) => sponsor.name === "Revolut")).toHaveLength(1);
    expect(merged.find((sponsor) => sponsor.name === "Revolut")?.image).toBe("https://example.com/revolut-latest.png");
    expect(merged.find((sponsor) => sponsor.name === "AWS")).toEqual({
      name: "AWS",
      website: "https://aws.amazon.com/",
      image: "https://example.com/aws.svg",
    });
    expect(merged.find((sponsor) => sponsor.name === "GK")).toEqual({
      name: "GK",
      website: "https://www.gk-software.com/us/about/about-gk",
      image: "https://example.com/gk.png",
    });
    expect(merged.filter((sponsor) => sponsor.name.toLowerCase().includes("allianz"))).toHaveLength(1);
    expect(merged.filter((sponsor) => sponsor.name.toLowerCase().includes("capitol"))).toHaveLength(1);
    expect(merged.some((sponsor) => sponsor.name === "Basic Only")).toBe(false);
  });
});
