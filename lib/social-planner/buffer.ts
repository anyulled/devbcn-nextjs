import { z } from "zod";

import type { SocialNetwork } from "@/lib/shared/social-planner-types";
import type {
  BufferChannelSummary,
  BufferHistoryPost,
  BufferOrganization,
  BufferQueuePost,
  BufferTagSummary,
  CreateBufferPostInput,
  CreateBufferPostResult,
} from "@/lib/social-planner/buffer-upload";
import { BufferRejectedError, BufferUncertainResultError, fetchBufferJson, getBufferApiKey, isAssetFailureMessage } from "@/lib/social-planner/buffer-upload";

export type { BufferChannelSummary, BufferHistoryPost, BufferOrganization, BufferQueuePost, BufferTagSummary, CreateBufferPostInput, CreateBufferPostResult };
export { BufferRejectedError, BufferUncertainResultError };
export { uploadBufferMediaFromUrl } from "@/lib/social-planner/buffer-upload";

const BUFFER_GRAPHQL_URL = "https://api.buffer.com";
const DUE_AT_TOLERANCE_MS = 5 * 60_000;
const MIN_MATCH_OVERLAP = 0.85;
const MAX_QUEUE_PAGES = 10;

const graphQlChannelSchema = z.object({
  id: z.string(),
  service: z.string(),
  name: z.string().default(""),
  isDisconnected: z.boolean().default(false),
});

const directoryResponseSchema = z.object({
  data: z.object({
    account: z.object({
      organizations: z.array(z.object({ id: z.string() })),
    }),
  }),
});

const channelsResponseSchema = z.object({
  data: z.object({
    channels: z.array(graphQlChannelSchema).default([]),
  }),
});

const tagsResponseSchema = z.object({
  data: z.object({
    tagsV2: z.object({
      edges: z
        .array(
          z.object({
            node: z.object({
              id: z.string(),
              name: z.string(),
              color: z.string().nullable().optional(),
            }),
          })
        )
        .default([]),
      pageInfo: z.object({ hasNextPage: z.boolean().default(false), endCursor: z.string().nullable().optional() }).optional(),
    }),
  }),
});

const postsQuerySchema = z.object({
  data: z.object({
    posts: z.object({
      edges: z
        .array(
          z.object({
            node: z.object({
              id: z.string(),
              text: z.string().default(""),
              dueAt: z.string().default(""),
              channelId: z.string().default(""),
            }),
          })
        )
        .default([]),
      pageInfo: z
        .object({
          hasNextPage: z.boolean().default(false),
          endCursor: z.string().nullable().optional(),
        })
        .optional(),
    }),
  }),
});

const createPostResponseSchema = z.object({
  data: z.object({
    createPost: z.object({
      post: z
        .object({
          id: z.string(),
          dueAt: z.string(),
        })
        .optional(),
      message: z.string().optional(),
    }),
  }),
});

const createTagResponseSchema = z.object({
  data: z.object({
    createTag: z.object({
      tag: z.object({ id: z.string(), name: z.string(), color: z.string().nullable().optional() }).optional(),
      message: z.string().optional(),
    }),
  }),
});

function mapServiceToNetwork(service: string): SocialNetwork | null {
  switch (service.toLowerCase()) {
    case "instagram":
      return "instagram";
    case "linkedin":
      return "linkedin";
    case "twitter":
    case "x":
      return "twitter";
    case "bluesky":
      return "bluesky";
    default:
      return null;
  }
}

async function executeBufferGraphQl(query: string, variables?: Record<string, unknown>): Promise<unknown> {
  const apiKey = getBufferApiKey();
  const payload = JSON.stringify(variables ? { query, variables } : { query });
  const response = await fetchBufferJson(BUFFER_GRAPHQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: payload,
  });

  if (typeof response === "object" && response !== null && "errors" in response) {
    const errors = (response as { errors?: Array<{ message?: string }> }).errors;
    const message = errors?.[0]?.message ?? "Buffer GraphQL request failed";
    throw new BufferRejectedError(message, isAssetFailureMessage(message));
  }

  return response;
}

export async function fetchBufferDirectoryAndTags(preferredOrgId?: string | null): Promise<{
  organizations: BufferOrganization[];
  tagsByOrgId: Map<string, BufferTagSummary[]>;
}> {
  const rawDirectory = await executeBufferGraphQl(
    `query BufferAccountDirectory {
      account {
        organizations { id }
      }
    }`
  );

  const parsedDirectory = directoryResponseSchema.parse(rawDirectory);
  const allOrgIds = parsedDirectory.data.account.organizations.map((org) => org.id);
  const matchingOrgIds = preferredOrgId ? allOrgIds.filter((id) => id === preferredOrgId) : [];
  const targetOrgIds = matchingOrgIds.length > 0 ? matchingOrgIds : allOrgIds;

  const channelsByOrgId = new Map<string, BufferChannelSummary[]>();
  const tagsByOrgId = new Map<string, BufferTagSummary[]>();

  const fetchedEntries = await Promise.all(
    targetOrgIds.map(async (organizationId) => {
      const rawChannels = await executeBufferGraphQl(
        `query BufferChannels($organizationId: OrganizationId!) {
          channels(input: { organizationId: $organizationId }) { id service name isDisconnected }
        }`,
        { organizationId }
      );

      const parsedChannels = channelsResponseSchema.parse(rawChannels);
      const channels: BufferChannelSummary[] = parsedChannels.data.channels.map((ch) => ({
        id: ch.id,
        service: ch.service,
        normalizedNetwork: mapServiceToNetwork(ch.service),
        name: ch.name,
        isDisconnected: ch.isDisconnected,
        organizationId,
      }));
      const tags = await fetchTagPages(organizationId);
      return { organizationId, channels, tags };
    })
  );

  for (const entry of fetchedEntries) {
    channelsByOrgId.set(entry.organizationId, entry.channels);
    tagsByOrgId.set(entry.organizationId, entry.tags);
  }

  const organizations: BufferOrganization[] = allOrgIds.map((id) => ({
    id,
    channels: channelsByOrgId.get(id) ?? [],
  }));

  return { organizations, tagsByOrgId };
}

async function fetchTagPages(organizationId: string, after: string | null = null, cursors = new Set<string>(), page = 0): Promise<BufferTagSummary[]> {
  if (page >= 20) {
    throw new BufferRejectedError("Buffer tag discovery exceeded its pagination limit; no tags were changed");
  }

  const rawTags = await executeBufferGraphQl(
    `query BufferTags($organizationId: OrganizationId!, $after: String) {
      tagsV2(first: 50, after: $after, input: { organizationId: $organizationId }) {
        edges { node { id name color } }
        pageInfo { hasNextPage endCursor }
      }
    }`,
    { organizationId, after }
  );
  const parsedTags = tagsResponseSchema.parse(rawTags).data.tagsV2;
  const tags = parsedTags.edges.map((edge) => ({
    id: edge.node.id,
    name: edge.node.name,
    color: edge.node.color ?? null,
    organizationId,
  }));
  const nextCursor = parsedTags.pageInfo?.endCursor;
  if (!parsedTags.pageInfo?.hasNextPage) return tags;
  if (!nextCursor || cursors.has(nextCursor)) {
    throw new BufferRejectedError("Buffer tag discovery returned an incomplete pagination cursor; no tags were changed");
  }

  const nextCursors = new Set(cursors);
  nextCursors.add(nextCursor);
  return [...tags, ...(await fetchTagPages(organizationId, nextCursor, nextCursors, page + 1))];
}

export async function fetchBufferCategoryHistory(organizationId: string, channelIds: string[], tagId: string): Promise<BufferHistoryPost[]> {
  if (channelIds.length === 0) {
    return [];
  }

  const rawPosts = await executeBufferGraphQl(
    `query BufferSentHistory($input: PostsInput!) {
      posts(first: 50, input: $input) {
        edges { node { id text dueAt channelId assets { id } } }
      }
    }`,
    {
      input: {
        organizationId,
        filter: {
          status: ["sent"],
          channelIds,
          tagIds: [tagId],
        },
      },
    }
  );

  const parsed = postsQuerySchema.parse(rawPosts);
  return parsed.data.posts.edges.map((edge) => edge.node).filter((node) => node.text.trim().length > 0);
}

export async function createBufferTag(organizationId: string, name: string, color: string): Promise<BufferTagSummary> {
  const rawResult = await executeBufferGraphQl(
    `mutation CreateEditorialTag($input: CreateTagInput!) {
      createTag(input: $input) {
        ... on TagActionSuccess { tag { id name color } }
        ... on MutationError { message }
      }
    }`,
    { input: { organizationId, tag: { name, color } } }
  );

  const parsed = createTagResponseSchema.parse(rawResult);
  const tag = parsed.data.createTag.tag;
  if (!tag) {
    throw new BufferRejectedError(parsed.data.createTag.message ?? `Buffer rejected creation of editorial tag ${name}`);
  }

  return { id: tag.id, name: tag.name, color: tag.color ?? null, organizationId };
}

export async function createBufferPost(input: CreateBufferPostInput): Promise<CreateBufferPostResult> {
  const mutationInput: Record<string, unknown> = {
    text: input.text,
    channelId: input.channelId,
    schedulingType: "automatic",
    mode: "customScheduled",
    needsApproval: false,
    dueAt: input.dueAt,
    assets: [{ image: { id: input.bufferAssetId } }],
  };

  if (input.tagId) {
    mutationInput.tagIds = [input.tagId];
  }

  const rawResult = await executeBufferGraphQl(
    `mutation CreateSocialPost($input: CreatePostInput!) {
      createPost(input: $input) {
        ... on PostActionSuccess { post { id dueAt } }
        ... on MutationError { message }
      }
    }`,
    { input: mutationInput }
  );

  const parsed = createPostResponseSchema.parse(rawResult);
  const outcome = parsed.data.createPost;
  if (outcome.post) {
    return {
      postId: outcome.post.id,
      dueAt: outcome.post.dueAt,
    };
  }

  const message = outcome.message ?? "Buffer rejected createPost mutation";
  throw new BufferRejectedError(message, isAssetFailureMessage(message));
}

export function normalizeTextForMatching(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function computeTokenOverlapScore(expected: string, candidate: string): number {
  if (!expected || !candidate) {
    return 0;
  }

  if (expected === candidate) {
    return 1;
  }

  const expectedTokens = expected.split(" ").filter(Boolean);
  const candidateTokens = candidate.split(" ").filter(Boolean);
  if (expectedTokens.length === 0 || candidateTokens.length === 0) {
    return 0;
  }

  const candidateTokenSet = new Set(candidateTokens);
  const expectedTokenSet = new Set(expectedTokens);
  const expectedHits = expectedTokens.filter((token) => candidateTokenSet.has(token)).length;
  const candidateHits = candidateTokens.filter((token) => expectedTokenSet.has(token)).length;
  return Math.min(expectedHits / expectedTokens.length, candidateHits / candidateTokens.length);
}

function isMatchingQueueCandidate(node: BufferQueuePost, targetNormalized: string, targetTimeMs: number): boolean {
  if (!node.dueAt) {
    return false;
  }

  const timeDiffMs = Math.abs(new Date(node.dueAt).getTime() - targetTimeMs);
  if (Number.isNaN(timeDiffMs) || timeDiffMs > DUE_AT_TOLERANCE_MS) {
    return false;
  }

  return computeTokenOverlapScore(targetNormalized, normalizeTextForMatching(node.text)) >= MIN_MATCH_OVERLAP;
}

async function searchQueuePages(
  input: { organizationId: string; channelId: string; targetNormalized: string; targetTimeMs: number },
  page: number,
  after: string | null
): Promise<BufferQueuePost | null> {
  if (page >= MAX_QUEUE_PAGES) {
    throw new BufferUncertainResultError("Buffer queue search exceeded pagination limit; cannot confirm post is absent");
  }

  const rawPosts = await executeBufferGraphQl(
    `query BufferQueueLookup($input: PostsInput!, $after: String) {
      posts(first: 50, after: $after, input: $input) {
        edges { node { id text dueAt channelId } }
        pageInfo { hasNextPage endCursor }
      }
    }`,
    {
      after,
      input: {
        organizationId: input.organizationId,
        filter: {
          status: ["scheduled", "sent"],
          channelIds: [input.channelId],
        },
      },
    }
  );

  const parsed = postsQuerySchema.parse(rawPosts);
  const match = parsed.data.posts.edges.map((edge) => edge.node).find((node) => isMatchingQueueCandidate(node, input.targetNormalized, input.targetTimeMs));
  if (match) {
    return match;
  }

  const pageInfo = parsed.data.posts.pageInfo;
  if (!pageInfo?.hasNextPage) {
    return null;
  }

  if (!pageInfo.endCursor || pageInfo.endCursor === after) {
    throw new BufferUncertainResultError("Buffer queue search returned incomplete pagination cursor");
  }

  return searchQueuePages(input, page + 1, pageInfo.endCursor);
}

export function findMatchingQueuePost(input: { organizationId: string; channelId: string; text: string; dueAt: string }): Promise<BufferQueuePost | null> {
  return searchQueuePages(
    {
      organizationId: input.organizationId,
      channelId: input.channelId,
      targetNormalized: normalizeTextForMatching(input.text),
      targetTimeMs: new Date(input.dueAt).getTime(),
    },
    0,
    null
  );
}
