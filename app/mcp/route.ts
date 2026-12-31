import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { searchConference } from "@/lib/server/conference-search";
import { CONFERENCE_DATA_SECTIONS, getConferenceData } from "@/lib/server/conference-information";
import { readBoundedBody } from "@/lib/server/public-api-guards";

export async function POST(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return new Response("Forbidden origin", { status: 403 });
  const rawBody = await readBoundedBody(request);
  if (!rawBody.ok) {
    return new Response("Payload Too Large", { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  const boundedRequest = new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body: rawBody.text,
  });
  const server = new McpServer({ name: "com.devbcn/conference", version: "1.0.0" });
  server.registerTool(
    "conference_information",
    {
      title: "DevBcn conference information",
      description: "Read public event, ticket, speaker, talk or sponsor information for a DevBcn edition.",
      inputSchema: { section: z.enum(CONFERENCE_DATA_SECTIONS), year: z.enum(["2023", "2024", "2025", "2026", "2027"]).optional() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ section, year }) => {
      try {
        return { content: [{ type: "text", text: JSON.stringify(await getConferenceData(section, year)) }] };
      } catch (error) {
        console.error("MCP conference lookup failed", error);
        return { isError: true, content: [{ type: "text", text: "Conference information is temporarily unavailable." }] };
      }
    }
  );
  server.registerTool(
    "ask",
    {
      description: "Find public DevBcn information using keyword search.",
      inputSchema: { query: z.object({ text: z.string().min(1).max(500) }) },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ query }) => {
      try {
        const results = await searchConference(query.text);
        const response = results.length
          ? { _meta: { response_type: "answer", version: "0.55" }, results }
          : { _meta: { response_type: "failure", version: "0.55" }, error: { code: "NO_RESULTS", message: "No matching information found." } };
        return { content: [{ type: "text", text: JSON.stringify(response) }] };
      } catch (error) {
        console.error("MCP conference search failed", error);
        return { isError: true, content: [{ type: "text", text: "Conference information is temporarily unavailable." }] };
      }
    }
  );
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(boundedRequest);
}
