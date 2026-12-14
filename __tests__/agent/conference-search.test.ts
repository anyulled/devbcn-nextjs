import { describe, expect, it } from "@jest/globals";
import { searchConference } from "@/lib/server/conference-search";

describe("conference search", () => {
  it("returns the selected event edition", async () => {
    const results = await searchConference("When is DevBcn 2027?");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ name: "DevBcn 2027 event", url: "https://www.devbcn.com/2027" });
    expect(results[0].description).toContain("2027-07-06");
  });

  it("does not invent results for unsupported questions or editions", async () => {
    await expect(searchConference("weather in Madrid")).resolves.toEqual([]);
    await expect(searchConference("DevBcn 2099 dates")).resolves.toEqual([]);
  });

  it("does not expose speakers when the edition hides them", async () => {
    const results = await searchConference("speakers 2027");
    expect(JSON.parse(results[0].description)).toEqual({ year: "2027", published: false, speakers: [] });
  });
});
