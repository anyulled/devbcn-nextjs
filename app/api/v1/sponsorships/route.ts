import { authorize, createSchema, list, mutate, parseBody } from "@/lib/server/sponsorship-api";
export async function GET(request: Request) {
  return authorize(request, "read") ?? list(request);
}
export async function POST(request: Request) {
  const denied = authorize(request, "write");
  if (denied) return denied;
  const payload = await parseBody(request, createSchema);
  return payload instanceof Response ? payload : mutate(payload);
}
