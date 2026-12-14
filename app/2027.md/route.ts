import { home2027MarkdownResponse } from "@/lib/server/home-2027-markdown";

export function GET(): Promise<Response> {
  return home2027MarkdownResponse(false);
}
