import CodeOfConductText from "@/components/legal/CodeOfConductText";
import { renderMarkdown } from "@/lib/shared/react-markdown";

export function GET(): Response {
  return new Response(`# DevBcn Code of Conduct\n\n${renderMarkdown(CodeOfConductText()).trim()}\n`, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
