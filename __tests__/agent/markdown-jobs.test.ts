import { expect } from "@jest/globals";
import { GET as list } from "@/app/markdown-jobs/[year]/route";
import { GET as detail } from "@/app/markdown-jobs/[year]/[company]/route";
import { getCompanyJobOffersForEditionBySlug, getJobOffersForEdition } from "@/lib/supabase/public-queries";

jest.mock("@/lib/supabase/public-queries", () => ({ getJobOffersForEdition: jest.fn(), getCompanyJobOffersForEditionBySlug: jest.fn() }));

const request = new Request("https://www.devbcn.com/2026/job-offers.md");

describe("Job offer Markdown", () => {
  it("links to the published companies", async () => {
    jest.mocked(getJobOffersForEdition).mockResolvedValueOnce([{ id: "example", name: "Example", description: "", logo: "", offers: [] }]);
    const response = await list(request, { params: Promise.resolve({ year: "2026" }) });
    expect(await response.text()).toContain("/2026/job-offers/example.md");
  });

  it("returns 404 for an unknown company and 503 for a data outage", async () => {
    jest.mocked(getCompanyJobOffersForEditionBySlug).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("unavailable"));
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const context = { params: Promise.resolve({ year: "2026", company: "missing" }) };
    expect((await detail(request, context)).status).toBe(404);
    expect((await detail(request, context)).status).toBe(503);
    error.mockRestore();
  });
});
