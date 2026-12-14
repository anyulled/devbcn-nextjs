import { describe, expect, it, jest } from "@jest/globals";

describe("conference search filtering", () => {
  it("understands a Spanish request to list speakers without treating filler words as names", async () => {
    jest.resetModules();
    jest.doMock("@/lib/server/conference-information", () => ({
      getConferenceData: async () => ({ year: "2026", published: true, speakers: [{ id: "1", fullName: "Ana García" }] }),
    }));
    const { searchConference } = await import("@/lib/server/conference-search");
    const results = await searchConference("¿Qué ponentes hay en 2026?");
    expect(results).toHaveLength(1);
    expect(JSON.parse(results[0].description)).toMatchObject({ speakers: [{ fullName: "Ana García" }] });
    jest.dontMock("@/lib/server/conference-information");
  });

  it("recognizes questions about who sponsors an edition", async () => {
    jest.resetModules();
    jest.doMock("@/lib/server/conference-information", () => ({ getConferenceData: async () => ({ year: "2027", sponsors: {} }) }));
    const { searchConference } = await import("@/lib/server/conference-search");
    const results = await searchConference("¿Quién patrocina la edición 2027?");
    expect(results).toHaveLength(1);
    expect(results[0].name).toBe("DevBcn 2027 sponsors");
    jest.dontMock("@/lib/server/conference-information");
  });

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
