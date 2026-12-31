import { z } from "zod";
import { searchConference } from "@/lib/server/conference-search";
import { parseJsonSafely, readBoundedBody } from "@/lib/server/public-api-guards";

const requestSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number()]),
  method: z.literal("message/send"),
  params: z.object({
    message: z.object({
      role: z.literal("user"),
      messageId: z.string().min(1),
      parts: z
        .array(z.object({ kind: z.literal("text"), text: z.string().max(500) }))
        .min(1)
        .max(5),
      contextId: z.string().optional(),
    }),
  }),
});

export async function POST(request: Request): Promise<Response> {
  const rawBody = await readBoundedBody(request);
  if (!rawBody.ok) {
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request body too large" } },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }
  const body = parseJsonSafely(rawBody.text);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } }, { status: 400 });
  try {
    const results = await searchConference(parsed.data.params.message.parts.map((part) => part.text).join(" "));
    const answer = results.length
      ? JSON.stringify(results)
      : "No matching information found. Ask about an event, tickets, speakers, talks, or sponsors, and optionally specify an edition year.";
    return Response.json({
      jsonrpc: "2.0",
      id: parsed.data.id,
      result: {
        kind: "message",
        role: "agent",
        messageId: crypto.randomUUID(),
        contextId: parsed.data.params.message.contextId ?? crypto.randomUUID(),
        parts: [{ kind: "text", text: answer }],
      },
    });
  } catch (error) {
    console.error("A2A conference search failed", error);
    return Response.json(
      { jsonrpc: "2.0", id: parsed.data.id, error: { code: -32603, message: "Conference information is temporarily unavailable" } },
      { status: 503 }
    );
  }
}
