import PrivacyPolicy from "@/components/legal/PrivacyPolicy";
import TermsText from "@/components/legal/TermsText";
import { renderMarkdown } from "@/lib/shared/react-markdown";

export function GET(): Response {
  const content = [`# DevBcn Terms and Conditions`, renderMarkdown(TermsText()).trim(), renderMarkdown(PrivacyPolicy()).trim()];
  return new Response(`${content.join("\n\n")}\n`, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
