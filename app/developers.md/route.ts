import DeveloperDocumentation from "@/components/agents/DeveloperDocumentation";
import { renderMarkdown } from "@/lib/shared/react-markdown";

export function GET(): Response {
  return new Response(`# DevBcn developer documentation\n\n${renderMarkdown(DeveloperDocumentation()).trim()}\n`, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
