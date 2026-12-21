import type { PostCategory } from "@/lib/shared/social-planner-types";

export function isValidCampaignCopy(category: PostCategory, content: string): boolean {
  const text = content.normalize("NFKC");
  if (text.includes("—")) return false;
  if (/\p{Sc}|\b(?:eur|euros?|usd|dollars?|gbp|pounds?)\b|\d(?:eur|euros?|usd|gbp)\b/iu.test(text)) return false;
  if (new Set(text.match(/https?:\/\/[^\s]+/gi) ?? []).size > 1) return false;
  if (category === "cfp")
    return !/\b(?:\d+|one|two|three|seven)\s+(?:hours?|days?|weeks?)\s+(?:left|remaining|to go|until|to submit)\b|\bin\s+\d+\s+(?:days?|hours?|weeks?)\b/i.test(
      text
    );
  return true;
}
