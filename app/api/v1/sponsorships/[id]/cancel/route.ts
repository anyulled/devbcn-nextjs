import { z } from "zod";
import { authorize, cancelSchema, mutateExisting, parseBody } from "@/lib/server/sponsorship-api";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorize(request, "write");
  if (denied) return denied;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return Response.json({ error: "Invalid identifier" }, { status: 400 });
  const payload = await parseBody(request, cancelSchema);
  return payload instanceof Response ? payload : mutateExisting(id, payload, true);
}
