const string = { type: "string" };
const id = { type: "string", format: "uuid" };
const version = { type: "integer", minimum: 1 };
const common = { externalId: string, edition: { type: "string", pattern: "^20[0-9]{2}$" } };
const fields = { ...common, name: string, categoryId: { type: "integer", minimum: 1 } };
const contact = {
  type: "object",
  additionalProperties: false,
  required: ["email"],
  properties: {
    name: { type: "string", maxLength: 255 },
    email: { type: "string", format: "email", maxLength: 255 },
  },
};
const contacts = { type: "array", items: contact };
const body = (properties: object, required: string[], dependentRequired?: object) => ({
  required: true,
  content: {
    "application/json": { schema: { type: "object", additionalProperties: false, properties, required, ...(dependentRequired ? { dependentRequired } : {}) } },
  },
});
const readiness = {
  type: "object",
  required: ["logo", "website", "contactConfigured", "publication"],
  properties: {
    logo: { type: "boolean" },
    website: { type: "boolean" },
    contactConfigured: { type: "boolean" },
    publication: { type: "string", enum: ["draft", "published", "needs_review"] },
  },
};
const sponsorship = {
  type: "object",
  properties: {
    id,
    externalId: { type: ["string", "null"] },
    edition: string,
    name: string,
    category: { anyOf: [{ type: "null" }, { type: "object", properties: { id: { type: "integer" }, name: string } }] },
    effectiveJobOfferQuota: { type: "integer" },
    version,
    cancelledAt: { type: ["string", "null"], format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
    readiness,
  },
};
const json = (schema: object) => ({ content: { "application/json": { schema } } });
const mutationSuccess = {
  description: "Mutation result",
  ...json({
    type: "object",
    required: ["outcome", "sponsorId", "version"],
    properties: { outcome: { type: "string", enum: ["created", "confirmed", "updated"] }, sponsorId: id, version },
  }),
};
const categoryResponses = {
  "200": {
    description: "Categories",
    ...json({
      type: "object",
      properties: {
        items: { type: "array", items: { type: "object", properties: { id: { type: "integer" }, name: string, defaultJobOfferQuota: { type: "integer" } } } },
      },
    }),
  },
};
const listResponses = {
  "200": {
    description: "Sponsorships",
    ...json({
      type: "object",
      properties: {
        items: { type: "array", items: sponsorship },
        pagination: { type: "object", properties: { limit: { type: "integer" }, nextCursor: { type: ["string", "null"], format: "uuid" } } },
      },
    }),
  },
};
const responses = {
  "200": { description: "Success" },
  "400": { description: "Invalid request" },
  "401": { description: "Invalid credential" },
  "404": { description: "Not found" },
  "409": { description: "Mapping or version conflict" },
  "422": { description: "Invalid category or sponsorship" },
  "503": { description: "Integration unavailable" },
};
const security = [{ sponsorshipBearer: [] }];
const idParameter = { name: "id", in: "path", required: true, schema: id };
export const sponsorshipOpenApi = {
  "/api/v1/sponsorships": {
    get: {
      operationId: "listSponsorships",
      security,
      parameters: [
        { name: "edition", in: "query", schema: common.edition },
        { name: "updatedSince", in: "query", schema: { type: "string", format: "date-time" } },
        { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 50 } },
        { name: "cursor", in: "query", schema: id },
      ],
      responses: { ...responses, ...listResponses },
    },
    post: {
      operationId: "registerSponsorship",
      security,
      description:
        "Create idempotently by externalId and edition, or explicitly link an existing sponsor with sponsorId and version. Requires write credential.",
      requestBody: body({ ...fields, sponsorId: id, version, contacts }, ["externalId", "edition", "name", "categoryId"], {
        sponsorId: ["version"],
        version: ["sponsorId"],
      }),
      responses: { ...responses, "200": mutationSuccess, "201": mutationSuccess },
    },
  },
  "/api/v1/sponsorships/{id}": {
    get: {
      operationId: "getSponsorship",
      security,
      parameters: [idParameter],
      responses: { ...responses, "200": { description: "Sponsorship", ...json(sponsorship) } },
    },
    patch: {
      operationId: "updateSponsorship",
      security,
      parameters: [idParameter],
      description: "Requires write credential and current version.",
      requestBody: body({ ...fields, version, contacts }, ["externalId", "edition", "name", "categoryId", "version"]),
      responses: { ...responses, "200": mutationSuccess },
    },
  },
  "/api/v1/sponsorships/{id}/cancel": {
    post: {
      operationId: "cancelSponsorship",
      security,
      parameters: [idParameter],
      description: "Requires write credential and current version.",
      requestBody: body({ ...common, version }, ["externalId", "edition", "version"]),
      responses: { ...responses, "200": mutationSuccess },
    },
  },
  "/api/v1/sponsorship-categories": { get: { operationId: "listSponsorshipCategories", security, responses: { ...responses, ...categoryResponses } } },
};
