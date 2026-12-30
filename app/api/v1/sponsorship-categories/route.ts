import { authorize, categories } from "@/lib/server/sponsorship-api";
export async function GET(request: Request) {
  return authorize(request, "read") ?? categories();
}
