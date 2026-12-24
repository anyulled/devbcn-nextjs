import { describe, expect, it } from "@jest/globals";
import { getHome2027Markdown, home2027MarkdownResponse } from "@/lib/server/home-2027-markdown";
import { getPastFeaturedSponsors, getSponsorsForEdition } from "@/lib/supabase/public-queries";
import { cacheLife, cacheTag } from "next/cache";

jest.mock("next/cache", () => ({ cacheTag: jest.fn(), cacheLife: jest.fn() }));
jest.mock("@/lib/supabase/public-queries", () => ({ getSponsorsForEdition: jest.fn(), getPastFeaturedSponsors: jest.fn() }));

describe("Conference homepage Markdown", () => {
  it("includes the current sponsors and uses their invalidation tag", async () => {
    jest.mocked(getSponsorsForEdition).mockResolvedValueOnce({
      top: [{ name: "Example", website: "https://example.com", image: "logo.png" }],
      premium: null,
      regular: null,
      basic: null,
      communities: null,
      media_partners: null,
      supporters: null,
    });
    const body = await getHome2027Markdown();
    expect(body).toContain("[Example](https://example.com)");
    expect(body).toContain("Conference tracks");
    expect(body).toContain("- AI Engineering");
    expect(body).toContain("- AI Product Building");
    expect(body).toContain("Held during DevBcn in July");
    expect(body).toContain("Before you go");
    expect(cacheTag).toHaveBeenCalledWith("sponsors:2027");
    expect(cacheLife).toHaveBeenCalledWith(expect.objectContaining({ revalidate: 86400 }));
    expect(getSponsorsForEdition).toHaveBeenCalledWith("2027", { strict: true });
    expect(getPastFeaturedSponsors).not.toHaveBeenCalled();
  });

  it("does not cache a sponsor outage as a successful response", async () => {
    jest.mocked(getSponsorsForEdition).mockRejectedValueOnce(new Error("unavailable"));
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await home2027MarkdownResponse(true);
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toContain("Current sponsor information is temporarily unavailable");
    error.mockRestore();
  });
});
