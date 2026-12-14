import { describe, expect, it, jest } from "@jest/globals";
import { getConferenceData } from "@/lib/server/conference-information";

jest.mock("@/hooks/useSpeakers", () => ({ getSpeakers: jest.fn() }));
jest.mock("@/hooks/useTalks", () => ({ getTalks: jest.fn() }));
jest.mock("@/lib/supabase/public-queries", () => ({ getSponsorsForEdition: jest.fn() }));

describe("public conference information", () => {
  it("does not expose speakers or talks before the current edition is announced", async () => {
    await expect(getConferenceData("speakers", "2027")).resolves.toEqual({ year: "2027", published: false, speakers: [] });
    await expect(getConferenceData("talks", "2027")).resolves.toEqual({ year: "2027", published: false, talks: [] });
  });

  it("rejects unknown editions instead of returning the current edition", async () => {
    await expect(getConferenceData("event", "2099")).rejects.toThrow("Unknown conference edition");
  });

  it("returns the selected edition and official ticket link", async () => {
    await expect(getConferenceData("tickets", "2027")).resolves.toMatchObject({ year: "2027", url: "https://tickets.devbcn.com/event/devbcn-2027" });
  });
});
