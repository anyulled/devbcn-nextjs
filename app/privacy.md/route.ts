import PrivacyPolicy from "@/components/legal/PrivacyPolicy";
import { renderMarkdown } from "@/lib/shared/react-markdown";

export function GET(): Response {
  return new Response(`# DevBcn Privacy Policy\n\n${renderMarkdown(PrivacyPolicy()).trim()}\n`, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
