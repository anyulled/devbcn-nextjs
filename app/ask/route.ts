import { z } from "zod";
import { searchConference } from "@/lib/server/conference-search";
import { parseJsonSafely, readBoundedBody } from "@/lib/server/public-api-guards";

const payloadSchema = z.object({
  query: z.object({ text: z.string().trim().min(1).max(500) }),
  prefer: z.object({ streaming: z.boolean().optional() }).optional(),
});

export async function POST(request: Request): Promise<Response> {
  const rawBody = await readBoundedBody(request);
  if (!rawBody.ok) {
    return Response.json(
      { _meta: { response_type: "failure", version: "0.55" }, error: { code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds size limit." } },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }
  const body = parseJsonSafely(rawBody.text);
  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success)
    return Response.json(
      { _meta: { response_type: "failure", version: "0.55" }, error: { code: "INVALID_QUERY", message: "Provide query.text." } },
      { status: 400 }
    );
  try {
    const results = await searchConference(parsed.data.query.text);
    const meta = { response_type: "answer", version: "0.55" };
    const streaming = parsed.data.prefer?.streaming === true || request.headers.get("accept")?.includes("text/event-stream");
    if (streaming) {
      const events = [
        `event: start\ndata: ${JSON.stringify({ _meta: { ...meta, streaming: true } })}\n\n`,
        ...results.map((item, index) => `event: result\ndata: ${JSON.stringify({ index, item })}\n\n`),
        ...(results.length
          ? []
          : [
              `event: error\ndata: ${JSON.stringify({ _meta: { response_type: "failure", version: "0.55" }, error: { code: "NO_RESULTS", message: "No matching conference information found." } })}\n\n`,
            ]),
        `event: complete\ndata: ${JSON.stringify({ _meta: meta })}\n\n`,
      ];
      return new Response(events.join(""), { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
    }
    if (!results.length)
      return Response.json({
        _meta: { response_type: "failure", version: "0.55" },
        error: { code: "NO_RESULTS", message: "No matching conference information found." },
      });
    return Response.json({ _meta: meta, results });
  } catch (error) {
    console.error("Conference search failed", error);
    return Response.json(
      {
        _meta: { response_type: "failure", version: "0.55" },
        error: { code: "INTERNAL_ERROR", message: "Conference information is temporarily unavailable." },
      },
      { status: 503 }
    );
  }
}
