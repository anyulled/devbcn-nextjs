import { expect } from "@jest/globals";
import { GET } from "@/app/markdown-tags/[year]/[tag]/route";
import { getTagsFromTalk, getTalks } from "@/hooks/useTalks";

jest.mock("@/hooks/useTalks", () => ({ getTalks: jest.fn(), getTagsFromTalk: jest.fn() }));

const request = new Request("https://www.devbcn.com/2026/tags/example.md");

describe("Talk tags in Markdown", () => {
  it("links matching talks to their Markdown details", async () => {
    jest.mocked(getTalks).mockResolvedValueOnce([
      {
        groupId: 1,
        groupName: "Talks",
        sessions: [
          {
            id: "session-1",
            title: "A talk",
            description: "",
            startsAt: "",
            endsAt: "",
            isServiceSession: false,
            isPlenumSession: false,
            speakers: [],
            categories: [],
            roomId: 1,
            room: "",
            liveUrl: null,
            recordingUrl: null,
            status: "",
            isInformed: false,
            isConfirmed: false,
            questionAnswers: [],
          },
        ],
      },
    ]);
    jest.mocked(getTagsFromTalk).mockReturnValue(["Example Tag"]);
    const response = await GET(request, { params: Promise.resolve({ year: "2026", tag: "example-tag" }) });
    expect(await response.text()).toContain("/2026/talks/session-1.md");
  });

  it("keeps unannounced talks private without querying the source", async () => {
    jest.mocked(getTalks).mockClear();
    expect((await GET(request, { params: Promise.resolve({ year: "2027", tag: "example" }) })).status).toBe(404);
    expect(getTalks).not.toHaveBeenCalled();
  });

  it("distinguishes an unknown tag from a source outage", async () => {
    jest.mocked(getTalks).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("unavailable"));
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const context = { params: Promise.resolve({ year: "2026", tag: "example" }) };
    expect((await GET(request, context)).status).toBe(404);
    expect((await GET(request, context)).status).toBe(503);
    error.mockRestore();
  });
});
