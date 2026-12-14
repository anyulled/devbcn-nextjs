/** @jest-environment node */
import { expect } from "@jest/globals";
import { GET } from "@/app/feeds/conference.jsonl/route";
import { GET as schemaMap } from "@/app/schemamap.xml/route";
import { GET as robots } from "@/app/robots.txt/route";
import { getSpeakers } from "@/hooks/useSpeakers";
import { getTalks } from "@/hooks/useTalks";
import { getSponsorsForEdition } from "@/lib/supabase/public-queries";
import { cacheTag } from "next/cache";

jest.mock("next/cache", () => ({ cacheTag: jest.fn(), cacheLife: jest.fn() }));
jest.mock("@/hooks/useSpeakers", () => ({ getSpeakers: jest.fn() }));
jest.mock("@/hooks/useTalks", () => ({ getTalks: jest.fn() }));
jest.mock("@/lib/supabase/public-queries", () => ({ getSponsorsForEdition: jest.fn() }));

describe("Conference schema feed", () => {
  it("publishes a schema map and keeps the public API crawlable", async () => {
    const map = schemaMap();
    expect(map.headers.get("content-type")).toContain("application/xml");
    expect(await map.text()).toContain("<loc>https://www.devbcn.com/feeds/conference.jsonl</loc>");
    const response = robots();
    expect(response.headers.get("content-type")).toContain("text/plain");
    const rules = (await response.text()).split("\n").filter(Boolean);
    expect(rules).toEqual(
      expect.arrayContaining([
        "User-agent: *",
        "Allow: /",
        "Allow: /api/conference",
        "Allow: /api/v1/conference",
        "Disallow: /api/",
        "Disallow: /_next/",
        "Sitemap: https://www.devbcn.com/sitemap.xml",
        "schemamap: https://www.devbcn.com/schemamap.xml",
      ])
    );
  });

  it("includes published sponsors without requesting hidden speakers or talks", async () => {
    jest.mocked(getSponsorsForEdition).mockResolvedValueOnce({
      top: [{ name: "Example", website: "https://example.com", image: "logo.png" }],
      premium: null,
      regular: null,
      basic: null,
      communities: null,
      media_partners: null,
      supporters: null,
    });
    const response = await GET();
    const records = (await response.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { "@type": string; name: string });
    expect(records).toEqual(expect.arrayContaining([expect.objectContaining({ "@type": "Organization", name: "Example" })]));
    expect(getSpeakers).not.toHaveBeenCalled();
    expect(getTalks).not.toHaveBeenCalled();
    expect(cacheTag).toHaveBeenCalledWith("sessionize:2027", "sponsors:2027");
  });

  it("does not cache a failed data source as an empty feed", async () => {
    jest.mocked(getSponsorsForEdition).mockRejectedValueOnce(new Error("unavailable"));
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    error.mockRestore();
  });
});
