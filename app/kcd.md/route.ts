import KcdContent from "@/components/sections/kcd/KcdContent";
import { renderMarkdown } from "@/lib/shared/react-markdown";

export function GET(): Response {
  const links = [
    "- [X](https://twitter.com/kcdspain)",
    "- [LinkedIn](https://www.linkedin.com/company/kcdspain/)",
    "- [YouTube](https://www.youtube.com/channel/UC2666lycS6cx5a8KL_hBhKA)",
  ];
  return new Response(`# KCD Barcelona 2024\n\n${renderMarkdown(KcdContent()).trim()}\n\n## Social media\n\n${links.join("\n")}\n`, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
