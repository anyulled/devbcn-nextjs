import type { PostCategory } from "@/lib/shared/social-planner-types";

export function isValidCampaignCopy(category: PostCategory, content: string): boolean {
  const text = content.normalize("NFKC");
  if (text.includes("—")) return false;
  if (
    /(?:\p{Sc}|\b(?:eur|usd|gbp))\s*\d|\d\s*(?:\p{Sc}|(?:US|Canadian|Australian|New Zealand)\s+dollars?\b|(?:British|sterling)\s+pounds?\b|(?:eur|euros?|usd|dollars?|gbp|pounds?)\b)/iu.test(
      text
    )
  )
    return false;
  if (new Set(text.match(/https?:\/\/[^\s]+/gi) ?? []).size > 1) return false;
  if (category === "cfp")
    return !/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:hours?|days?|weeks?)\s+(?:left|remaining|to go|until|to submit)\b|\b(?:submit|closes?|opens?|ends?|deadline\s+is)\s+in\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:days?|hours?|weeks?)\b/i.test(
      text
    );
  return true;
}
