import { describe, expect, it, jest } from "@jest/globals";

describe("conference search filtering", () => {
  it("returns only talks matching a topic instead of presenting unrelated talks", async () => {
    jest.resetModules();
    jest.doMock("@/lib/server/conference-information", () => ({
      getConferenceData: async () => ({
        year: "2026",
        published: true,
        talks: [
          { id: "1", title: "Practical Java" },
          { id: "2", title: "Kubernetes operations" },
        ],
      }),
    }));
    const { searchConference } = await import("@/lib/server/conference-search");
    const results = await searchConference("charlas sobre java 2026");
    expect(results).toHaveLength(1);
    const result = JSON.parse(results[0].description) as { talks: Array<{ id: string; title: string }> };
    expect(result.talks).toEqual([{ id: "1", title: "Practical Java" }]);
    jest.dontMock("@/lib/server/conference-information");
  });
});
