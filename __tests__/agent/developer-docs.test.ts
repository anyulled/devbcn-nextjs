/** @jest-environment node */
import { expect } from "@jest/globals";
import { GET as api } from "@/app/api/conference/route";
import { GET as apiV1 } from "@/app/api/v1/conference/route";
import { GET as openapi } from "@/app/openapi.json/route";
import { GET as documentation } from "@/app/developers.md/route";
import { paginateConferenceData } from "@/lib/server/conference-pagination";

describe("Developer documentation and API versioning", () => {
  it("keeps the original and v1 endpoints on the same handler", () => {
    expect(apiV1).toBe(api);
  });

  it("describes the versioned endpoint and public protocols", async () => {
    const specification = (await openapi().json()) as { paths: Record<string, { get: { operationId: string } }> };
    expect(specification.paths["/api/v1/conference"].get.operationId).toBe("getConferenceInformationV1");
    const body = await documentation().text();
    expect(body).toContain("/api/v1/conference");
    expect(body).toContain("/mcp");
    expect(body).toContain("/a2a");
    expect(body).toContain("/ask");
  });

  it("returns structured problem details for invalid requests", async () => {
    const response = await apiV1(new Request("https://www.devbcn.com/api/v1/conference?section=invalid"));
    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toContain("application/problem+json");
    await expect(response.json()).resolves.toMatchObject({ status: 400, code: "INVALID_REQUEST" });
  });

  it("paginates collections without exposing unannounced speakers", async () => {
    const response = await apiV1(new Request("https://www.devbcn.com/api/v1/conference?section=speakers&year=2027&limit=1"));
    await expect(response.json()).resolves.toMatchObject({ published: false, speakers: [], pagination: { offset: 0, limit: 1, total: 0, nextOffset: null } });
    const page = paginateConferenceData({ year: "2026", talks: ["a", "b", "c"] }, "talks", { offset: 1, limit: 1 });
    expect(page).toEqual({ year: "2026", talks: ["b"], pagination: { offset: 1, limit: 1, total: 3, nextOffset: 2 } });
    const invalid = await apiV1(new Request("https://www.devbcn.com/api/v1/conference?section=event&limit=1"));
    expect(invalid.status).toBe(400);
    await expect(invalid.json()).resolves.toMatchObject({ code: "INVALID_PAGINATION" });
  });
});
