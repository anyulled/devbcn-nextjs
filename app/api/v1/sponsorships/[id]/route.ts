import { z } from "zod";
import { authorize, get, mutateExisting, parseBody, updateSchema } from "@/lib/server/sponsorship-api";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  return authorize(request, "read") ?? get((await params).id);
}
export async function PATCH(request: Request, { params }: Context) {
  const denied = authorize(request, "write");
  if (denied) return denied;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return Response.json({ error: "Invalid identifier" }, { status: 400 });
  const payload = await parseBody(request, updateSchema);
  return payload instanceof Response ? payload : mutateExisting(id, payload);
}
