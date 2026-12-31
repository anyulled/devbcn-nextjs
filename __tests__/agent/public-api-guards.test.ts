/** @jest-environment node */
import { describe, expect, it, jest } from "@jest/globals";
import { GET as conferenceApi } from "@/app/api/conference/route";
import { GET as contentIndexApi } from "@/app/api/content-index/route";
import { POST as askApi } from "@/app/ask/route";
import { POST as a2aApi } from "@/app/a2a/route";
import { POST as mcpApi } from "@/app/mcp/route";
import { MAX_PUBLIC_POST_BODY_BYTES, PUBLIC_API_CACHE_CONTROL } from "@/lib/server/public-api-guards";

jest.mock("@/lib/server/conference-search", () => ({ searchConference: jest.fn() }));
jest.mock("@/hooks/useSpeakers", () => ({ getSpeakers: jest.fn() }));
jest.mock("@/hooks/useTalks", () => ({ getTalks: jest.fn() }));
jest.mock("@/lib/supabase/public-queries", () => ({ getSponsorsForEdition: jest.fn() }));

describe("Public developer API DoS guards", () => {
  it("sets edge caching on valid /api/conference responses and rejects unknown query params", async () => {
    const ok = await conferenceApi(new Request("https://www.devbcn.com/api/conference?section=event&year=2027"));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe(PUBLIC_API_CACHE_CONTROL);

    const cacheBust = await conferenceApi(new Request("https://www.devbcn.com/api/conference?section=event&year=2027&cb=12345"));
    expect(cacheBust.status).toBe(400);
    expect(cacheBust.headers.get("cache-control")).toBe("no-store");
  });

  it("sets edge caching on valid /api/content-index responses and rejects unknown query params", async () => {
    const ok = await contentIndexApi(new Request("https://www.devbcn.com/api/content-index?year=2027&kind=speakers"));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe(PUBLIC_API_CACHE_CONTROL);

    const cacheBust = await contentIndexApi(new Request("https://www.devbcn.com/api/content-index?year=2027&kind=speakers&foo=bar"));
    expect(cacheBust.status).toBe(400);
    expect(cacheBust.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects oversized POST payloads with 413 on /ask, /a2a, and /mcp", async () => {
    const oversized = JSON.stringify({ query: { text: "a".repeat(MAX_PUBLIC_POST_BODY_BYTES + 100) } });

    const askRes = await askApi(
      new Request("https://www.devbcn.com/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: oversized })
    );
    expect(askRes.status).toBe(413);
    expect(askRes.headers.get("cache-control")).toBe("no-store");

    const a2aRes = await a2aApi(
      new Request("https://www.devbcn.com/a2a", { method: "POST", headers: { "Content-Type": "application/json" }, body: oversized })
    );
    expect(a2aRes.status).toBe(413);
    expect(a2aRes.headers.get("cache-control")).toBe("no-store");

    const mcpRes = await mcpApi(
      new Request("https://www.devbcn.com/mcp", { method: "POST", headers: { "Content-Type": "application/json" }, body: oversized })
    );
    expect(mcpRes.status).toBe(413);
    expect(mcpRes.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects requests whose declared Content-Length exceeds the limit", async () => {
    const res = await askApi(
      new Request("https://www.devbcn.com/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Content-Length": String(MAX_PUBLIC_POST_BODY_BYTES + 1) },
        body: "{}",
      })
    );
    expect(res.status).toBe(413);
  });
});
