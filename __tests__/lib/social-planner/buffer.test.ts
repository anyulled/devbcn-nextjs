/** @jest-environment node */

import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

import {
  BufferRejectedError,
  BufferUncertainResultError,
  createBufferTag,
  createBufferPost,
  fetchBufferCategoryHistory,
  fetchBufferDirectoryAndTags,
  findMatchingQueuePost,
  normalizeTextForMatching,
  uploadBufferMediaFromUrl,
} from "@/lib/social-planner/buffer";

describe("Buffer GraphQL and upload client", () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.BUFFER_API_KEY;

  beforeEach(() => {
    process.env.BUFFER_API_KEY = "buffer-secret-token";
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.BUFFER_API_KEY = originalKey;
  });

  it("loads organizations, channels, and tagsV2 entries", async () => {
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: {
            account: {
              organizations: [{ id: "org-1" }],
            },
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            channels: [
              { id: "ch-li", service: "linkedin", name: "DevBcn", isDisconnected: false },
              { id: "ch-ig", service: "instagram", name: "DevBcn IG", isDisconnected: true },
            ],
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            tagsV2: {
              edges: [{ node: { id: "tag-cfp", name: "CFP", color: "#0099ff" } }],
              pageInfo: { hasNextPage: true, endCursor: "cursor-1" },
            },
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            tagsV2: {
              edges: [{ node: { id: "tag-speaker", name: "Speakers", color: null } }],
              pageInfo: { hasNextPage: false, endCursor: "cursor-2" },
            },
          },
        })
      );
    globalThis.fetch = fetchMock;

    const result = await fetchBufferDirectoryAndTags();
    expect(result.organizations).toHaveLength(1);
    expect(result.organizations[0].channels[1].isDisconnected).toBe(true);
    expect(result.tagsByOrgId.get("org-1")).toEqual([
      { id: "tag-cfp", name: "CFP", color: "#0099ff", organizationId: "org-1" },
      { id: "tag-speaker", name: "Speakers", color: null, organizationId: "org-1" },
    ]);
    const tagPayload = JSON.parse(String(fetchMock.mock.calls[3]?.[1]?.body)) as { variables: { after: string } };
    expect(tagPayload.variables.after).toBe("cursor-1");
  });

  it("imports category-tagged sent history posts", async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValueOnce(
      Response.json({
        data: {
          posts: {
            edges: [
              { node: { id: "buf-hist-1", text: "Early bird closes Friday!", dueAt: "2027-02-26T09:00:00Z", channelId: "ch-li" } },
              { node: { id: "buf-hist-2", text: "   ", dueAt: "2027-02-26T15:00:00Z", channelId: "ch-li" } },
            ],
          },
        },
      })
    );

    const posts = await fetchBufferCategoryHistory("org-1", ["ch-li"], "tag-ticket");
    expect(posts).toHaveLength(1);
    expect(posts[0].id).toBe("buf-hist-1");
  });

  it("creates editorial tags using Buffer's createTag mutation", async () => {
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ data: { createTag: { tag: { id: "tag-community", name: "DevBcn / Community", color: "#A478FF" } } } }));
    globalThis.fetch = fetchMock;

    await expect(createBufferTag("org-1", "DevBcn / Community", "#A478FF")).resolves.toEqual({
      id: "tag-community",
      name: "DevBcn / Community",
      color: "#A478FF",
      organizationId: "org-1",
    });
    const payload = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      variables: { input: { organizationId: string; tag: { name: string; color: string } } };
    };
    expect(payload.variables.input).toEqual({ organizationId: "org-1", tag: { name: "DevBcn / Community", color: "#A478FF" } });
  });

  it("fails tag discovery when Buffer reports more pages without a cursor", async () => {
    globalThis.fetch = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ data: { account: { organizations: [{ id: "org-1" }] } } }))
      .mockResolvedValueOnce(Response.json({ data: { channels: [] } }))
      .mockResolvedValueOnce(Response.json({ data: { tagsV2: { edges: [], pageInfo: { hasNextPage: true, endCursor: null } } } }));

    await expect(fetchBufferDirectoryAndTags()).rejects.toThrow("incomplete pagination cursor");
  });

  it("uploads public image via 200 and polls 202 uploads until ready", async () => {
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "up-1", status: "ready" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "up-2", status: "processing" }), { status: 202 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "up-2", status: "processing" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "up-2", status: "ready" }), { status: 200 }));
    globalThis.fetch = fetchMock;

    const immediateId = await uploadBufferMediaFromUrl("https://cdn.example.com/a.png", "org-1");
    expect(immediateId).toBe("up-1");

    const polledId = await uploadBufferMediaFromUrl("https://cdn.example.com/b.jpg", "org-1", { pollDelayMs: 1 });
    expect(polledId).toBe("up-2");
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("omits tagIds when null and classifies MutationError vs HTTP 5xx", async () => {
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: {
            createPost: {
              post: { id: "post-ok", dueAt: "2027-03-02T09:00:00Z" },
            },
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            createPost: {
              message: "Attached image asset expired or invalid",
            },
          },
        })
      )
      .mockResolvedValueOnce(new Response("Bad gateway", { status: 502 }));
    globalThis.fetch = fetchMock;

    const created = await createBufferPost({
      text: "Hello Barcelona!",
      channelId: "ch-li",
      dueAt: "2027-03-02T09:00:00Z",
      tagId: null,
      bufferAssetId: "asset-1",
    });
    expect(created.postId).toBe("post-ok");
    const firstPayload = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      variables: { input: { tagIds?: string[]; needsApproval?: boolean } };
    };
    expect(firstPayload.variables.input.tagIds).toBeUndefined();
    expect(firstPayload.variables.input.needsApproval).toBe(false);

    await expect(
      createBufferPost({
        text: "Retry test",
        channelId: "ch-li",
        dueAt: "2027-03-02T09:00:00Z",
        tagId: "tag-cfp",
        bufferAssetId: "asset-bad",
      })
    ).rejects.toMatchObject({
      name: "BufferRejectedError",
      isAssetError: true,
    });

    await expect(
      createBufferPost({
        text: "Outage test",
        channelId: "ch-li",
        dueAt: "2027-03-02T09:00:00Z",
        tagId: "tag-cfp",
        bufferAssetId: "asset-1",
      })
    ).rejects.toBeInstanceOf(BufferUncertainResultError);
  });

  it("matches queued posts ignoring shortened URLs within 5-minute window", async () => {
    expect(normalizeTextForMatching("Join https://devbcn.com/2027 for CFP updates!")).toBe("join for cfp updates!");

    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValueOnce(
      Response.json({
        data: {
          posts: {
            edges: [
              {
                node: {
                  id: "buf-match-1",
                  text: "Join https://buff.ly/short99 for CFP updates!",
                  dueAt: "2027-03-01T09:03:00Z",
                  channelId: "ch-tw",
                },
              },
            ],
          },
        },
      })
    );

    const matched = await findMatchingQueuePost({
      organizationId: "org-1",
      channelId: "ch-tw",
      text: "Join https://www.devbcn.com/2027 for CFP updates!",
      dueAt: "2027-03-01T09:00:00Z",
    });

    expect(matched?.id).toBe("buf-match-1");
  });

  it("rejects immediately when BUFFER_API_KEY is missing", async () => {
    delete process.env.BUFFER_API_KEY;
    await expect(fetchBufferDirectoryAndTags()).rejects.toBeInstanceOf(BufferRejectedError);
  });

  it("uses OrganizationId! scalar, rejects short prefix matches, and paginates queue lookups", async () => {
    const dirFetch = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ data: { account: { organizations: [{ id: "org-1" }] } } }))
      .mockResolvedValueOnce(Response.json({ data: { channels: [{ id: "ch-tw", service: "twitter", name: "X", isDisconnected: false }] } }))
      .mockResolvedValueOnce(Response.json({ data: { tagsV2: { edges: [] } } }));
    globalThis.fetch = dirFetch;
    await fetchBufferDirectoryAndTags("org-1");
    expect(String(dirFetch.mock.calls[1]?.[1]?.body)).toContain("$organizationId: OrganizationId!");
    expect(String(dirFetch.mock.calls[2]?.[1]?.body)).toContain("$organizationId: OrganizationId!");

    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValueOnce(
      Response.json({
        data: {
          posts: {
            edges: [{ node: { id: "buf-prefix", text: "Join DevBcn", dueAt: "2027-03-01T09:00:00Z", channelId: "ch-tw" } }],
            pageInfo: { hasNextPage: false, endCursor: null },
          },
        },
      })
    );
    const noPrefixMatch = await findMatchingQueuePost({
      organizationId: "org-1",
      channelId: "ch-tw",
      text: "Join DevBcn sponsor Acme",
      dueAt: "2027-03-01T09:00:00Z",
    });
    expect(noPrefixMatch).toBeNull();

    globalThis.fetch = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: {
            posts: {
              edges: [{ node: { id: "buf-other", text: "Different post", dueAt: "2027-03-01T09:00:00Z", channelId: "ch-tw" } }],
              pageInfo: { hasNextPage: true, endCursor: "cursor-1" },
            },
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            posts: {
              edges: [{ node: { id: "buf-page-2", text: "Join DevBcn sponsor Acme", dueAt: "2027-03-01T09:00:00Z", channelId: "ch-tw" } }],
              pageInfo: { hasNextPage: false, endCursor: "cursor-2" },
            },
          },
        })
      );
    const page2Match = await findMatchingQueuePost({
      organizationId: "org-1",
      channelId: "ch-tw",
      text: "Join DevBcn sponsor Acme",
      dueAt: "2027-03-01T09:00:00Z",
    });
    expect(page2Match?.id).toBe("buf-page-2");
  });
});
