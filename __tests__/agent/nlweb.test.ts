import { POST } from "@/app/ask/route";
import { searchConference } from "@/lib/server/conference-search";
import { expect } from "@jest/globals";

jest.mock("@/lib/server/conference-search", () => ({ searchConference: jest.fn() }));

describe("NLWeb streaming", () => {
  it("returns SSE events when a streaming search has no matches", async () => {
    jest.mocked(searchConference).mockResolvedValueOnce([]);
    const response = await POST(
      new Request("https://www.devbcn.com/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: { text: "unknown" }, prefer: { streaming: true } }),
      })
    );
    const body = await response.text();
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(body).toContain("event: start");
    expect(body).toContain('"code":"NO_RESULTS"');
    expect(body).toContain("event: complete");
  });
});
