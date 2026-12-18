import { z } from "zod";

import type { SocialNetwork } from "@/lib/shared/social-planner-types";
import {
  BufferRejectedError,
  BufferUncertainResultError,
  fetchBufferJson,
  getBufferApiKey,
  isAssetFailureMessage,
  uploadBufferMediaFromUrl,
} from "@/lib/social-planner/buffer-upload";

export { BufferRejectedError, BufferUncertainResultError, uploadBufferMediaFromUrl };

const BUFFER_GRAPHQL_URL = "https://api.buffer.com";
const DUE_AT_TOLERANCE_MS = 5 * 60_000;
const MIN_MATCH_OVERLAP = 0.85;

export interface BufferChannelSummary {
  id: string;
  service: string;
  normalizedNetwork: SocialNetwork | null;
  name: string;
  isDisconnected: boolean;
  organizationId: string;
}

export interface BufferOrganization {
  id: string;
  channels: BufferChannelSummary[];
}

export interface BufferTagSummary {
  id: string;
  name: string;
  color: string | null;
  organizationId: string;
}

export interface BufferHistoryPost {
  id: string;
  text: string;
  dueAt: string;
  channelId: string;
}

export interface BufferQueuePost {
  id: string;
  text: string;
  dueAt: string;
  channelId: string;
}

export interface CreateBufferPostInput {
  text: string;
  channelId: string;
  dueAt: string;
  tagId: string | null;
  bufferAssetId: string;
}

export interface CreateBufferPostResult {
  postId: string;
  dueAt: string;
}

const graphQlChannelSchema = z.object({
  id: z.string(),
  service: z.string(),
  name: z.string().default(""),
  isDisconnected: z.boolean().default(false),
});

const directoryResponseSchema = z.object({
  data: z.object({
    account: z.object({
      organizations: z.array(
        z.object({
          id: z.string(),
          channels: z.array(graphQlChannelSchema).default([]),
        })
      ),
    }),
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
        organizations {
          id
          channels { id service name isDisconnected }
        }
      }
    }`
  );

  const parsedDirectory = directoryResponseSchema.parse(rawDirectory);
  const organizations: BufferOrganization[] = parsedDirectory.data.account.organizations.map((org) => ({
    id: org.id,
    channels: org.channels.map((ch) => ({
      id: ch.id,
      service: ch.service,
      normalizedNetwork: mapServiceToNetwork(ch.service),
      name: ch.name,
      isDisconnected: ch.isDisconnected,
      organizationId: org.id,
    })),
  }));

  const targetOrgIds = preferredOrgId ? organizations.filter((org) => org.id === preferredOrgId).map((org) => org.id) : organizations.map((org) => org.id);

  const tagsByOrgId = new Map<string, BufferTagSummary[]>();
  const tagEntries = await Promise.all(
    targetOrgIds.map(async (organizationId) => {
      const rawTags = await executeBufferGraphQl(
        `query BufferTags($organizationId: ID!) {
          tagsV2(first: 50, input: { organizationId: $organizationId }) {
            edges { node { id name color } }
          }
        }`,
        { organizationId }
      );
      const parsedTags = tagsResponseSchema.parse(rawTags);
      const tags: BufferTagSummary[] = parsedTags.data.tagsV2.edges.map((edge) => ({
        id: edge.node.id,
        name: edge.node.name,
        color: edge.node.color ?? null,
        organizationId,
      }));
      return [organizationId, tags] as const;
    })
  );

  for (const [orgId, tags] of tagEntries) {
    tagsByOrgId.set(orgId, tags);
  }

  return { organizations, tagsByOrgId };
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

export async function createBufferPost(input: CreateBufferPostInput): Promise<CreateBufferPostResult> {
  const mutationInput: Record<string, unknown> = {
    text: input.text,
    channelId: input.channelId,
    schedulingType: "automatic",
    mode: "customScheduled",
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

  if (expected === candidate || candidate.startsWith(expected) || expected.startsWith(candidate)) {
    return 1;
  }

  const expectedTokens = expected.split(" ").filter(Boolean);
  const candidateTokenSet = new Set(candidate.split(" ").filter(Boolean));
  if (expectedTokens.length === 0) {
    return 0;
  }

  const matchedCount = expectedTokens.filter((token) => candidateTokenSet.has(token)).length;
  return matchedCount / expectedTokens.length;
}

export async function findMatchingQueuePost(input: {
  organizationId: string;
  channelId: string;
  text: string;
  dueAt: string;
}): Promise<BufferQueuePost | null> {
  const rawPosts = await executeBufferGraphQl(
    `query BufferQueueLookup($input: PostsInput!) {
      posts(first: 50, input: $input) {
        edges { node { id text dueAt channelId } }
      }
    }`,
    {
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
  const targetNormalized = normalizeTextForMatching(input.text);
  const targetTimeMs = new Date(input.dueAt).getTime();

  return (
    parsed.data.posts.edges
      .map((edge) => edge.node)
      .find((node) => {
        if (!node.dueAt) {
          return false;
        }

        const timeDiffMs = Math.abs(new Date(node.dueAt).getTime() - targetTimeMs);
        if (Number.isNaN(timeDiffMs) || timeDiffMs > DUE_AT_TOLERANCE_MS) {
          return false;
        }

        return computeTokenOverlapScore(targetNormalized, normalizeTextForMatching(node.text)) >= MIN_MATCH_OVERLAP;
      }) ?? null
  );
}
