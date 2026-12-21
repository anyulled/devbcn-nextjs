import type { BufferTagMappings, EditorialTheme, PostCategory, SocialNetwork } from "@/lib/shared/social-planner-types";
import type { StyleExampleInput } from "@/lib/social-planner/ai-copy";

const EDITORIAL_THEMES: readonly EditorialTheme[] = ["community", "features", "talk_quality", "attendee_benefits", "devbcn_difference"];

export function resolveEditorialTheme(factsSnapshot: Record<string, unknown>): EditorialTheme | null {
  const value = factsSnapshot.editorialTheme;
  return typeof value === "string" && EDITORIAL_THEMES.includes(value as EditorialTheme) ? (value as EditorialTheme) : null;
}

export function getBufferTagForSlot(mappings: BufferTagMappings, category: PostCategory, factsSnapshot: Record<string, unknown>): string | null {
  const tags = new Map(Object.entries(mappings));
  const theme = resolveEditorialTheme(factsSnapshot);
  return (theme ? tags.get(theme) : null) ?? tags.get(category) ?? null;
}

export function groupEditorialStyleExamples(
  rows: Array<{ network: SocialNetwork; post_category: PostCategory; editorial_theme: EditorialTheme | null; content: string }>
): Map<string, StyleExampleInput[]> {
  const grouped = new Map<string, StyleExampleInput[]>();
  for (const row of rows) {
    const key = row.editorial_theme ? `${row.post_category}:${row.editorial_theme}` : row.post_category;
    const examples = grouped.get(key) ?? [];
    if (examples.length < 12) {
      examples.push({ network: row.network, content: row.content });
      grouped.set(key, examples);
    }
  }
  return grouped;
}

export function getStyleExamplesForSlot(
  examples: Map<string, StyleExampleInput[]>,
  category: PostCategory,
  factsSnapshot: Record<string, unknown>
): StyleExampleInput[] {
  const theme = resolveEditorialTheme(factsSnapshot);
  return (theme ? examples.get(`${category}:${theme}`) : undefined) ?? examples.get(category) ?? [];
}
