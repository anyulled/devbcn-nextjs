import { sponsorshipOpenApi } from "@/lib/server/sponsorship-openapi";

export function GET(): Response {
  const problemSchema = {
    type: "object",
    required: ["type", "title", "status", "detail", "code"],
    properties: {
      type: { type: "string", format: "uri-reference" },
      title: { type: "string" },
      status: { type: "integer" },
      detail: { type: "string" },
      code: { type: "string" },
    },
  };
  const specification = {
    openapi: "3.1.0",
    info: { title: "DevBcn conference information", version: "1.0.0", description: "Public conference information and authenticated sponsorship management." },
    servers: [{ url: "https://www.devbcn.com" }],
    paths: {
      "/api/conference": {
        get: {
          operationId: "getConferenceInformation",
          summary: "Get conference information by edition and topic",
          parameters: [
            {
              name: "section",
              in: "query",
              schema: { type: "string", enum: ["event", "tickets", "speakers", "talks", "sponsors"], default: "event" },
              description: "Information to retrieve",
            },
            {
              name: "year",
              in: "query",
              schema: { type: "string", enum: ["2023", "2024", "2025", "2026", "2027"] },
              description: "Conference edition; defaults to the current edition",
            },
            {
              name: "limit",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 100 },
              description: "Optional page size for speakers or talks; defaults to 50 when offset is supplied",
            },
            {
              name: "offset",
              in: "query",
              schema: { type: "integer", minimum: 0, maximum: 999999 },
              description: "Optional zero-based offset for speakers or talks",
            },
          ],
          responses: {
            "200": {
              description: "Public conference information",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["year"],
                    properties: {
                      year: { type: "string", description: "Conference edition" },
                      name: { type: "string" },
                      theme: { type: "string" },
                      start: { type: "string", format: "date-time" },
                      end: { type: "string", format: "date-time" },
                      venue: { type: "string" },
                      tracks: { type: "string" },
                      url: { type: "string", format: "uri" },
                      published: { type: "boolean", description: "Whether the selected speakers or talks have been announced" },
                      pagination: {
                        type: "object",
                        description: "Present when pagination parameters are supplied",
                        required: ["offset", "limit", "total", "nextOffset"],
                        properties: {
                          offset: { type: "integer" },
                          limit: { type: "integer" },
                          total: { type: "integer" },
                          nextOffset: { anyOf: [{ type: "integer" }, { type: "null" }] },
                        },
                      },
                      speakers: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            id: { type: "string" },
                            fullName: { type: "string" },
                            bio: { type: "string" },
                            tagLine: { type: "string" },
                            profilePicture: { type: "string" },
                            links: {
                              type: "array",
                              items: { type: "object", properties: { title: { type: "string" }, url: { type: "string" }, linkType: { type: "string" } } },
                            },
                          },
                        },
                      },
                      talks: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            id: { type: "string" },
                            title: { type: "string" },
                            description: { type: "string" },
                            startsAt: { type: "string" },
                            endsAt: { type: "string" },
                            room: { type: "string" },
                            speakers: { type: "array", items: { type: "object", properties: { id: { type: "string" }, name: { type: "string" } } } },
                          },
                        },
                      },
                      categories: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string" },
                            price: { type: "string" },
                            startDate: { type: "string", format: "date-time" },
                            endDate: { type: "string", format: "date-time" },
                          },
                        },
                      },
                      sponsors: {
                        type: "object",
                        additionalProperties: {
                          anyOf: [
                            { type: "null" },
                            {
                              type: "array",
                              items: { type: "object", properties: { name: { type: "string" }, website: { type: "string" }, image: { type: "string" } } },
                            },
                          ],
                        },
                      },
                    },
                  },
                },
              },
            },
            "400": {
              description: "Invalid section or edition",
              content: { "application/problem+json": { schema: problemSchema } },
            },
            "503": { description: "Information temporarily unavailable", content: { "application/problem+json": { schema: problemSchema } } },
          },
        },
      },
    },
  };
  return Response.json({
    ...specification,
    components: { securitySchemes: { sponsorshipBearer: { type: "http", scheme: "bearer", description: "Separate server-side read and write credentials" } } },
    paths: {
      ...specification.paths,
      ...sponsorshipOpenApi,
      "/api/v1/conference": { get: { ...specification.paths["/api/conference"].get, operationId: "getConferenceInformationV1" } },
    },
  });
}
