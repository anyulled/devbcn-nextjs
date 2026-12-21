import type { SupabaseClient } from "@supabase/supabase-js";

import type { EditorialTheme, PostCategory, SocialNetwork } from "@/lib/shared/social-planner-types";
import { resolveEditorialTheme } from "@/lib/social-planner/editorial-theme-routing";

export async function loadRegenerationStyleExamples(
  supabase: SupabaseClient,
  input: { network: SocialNetwork; postCategory: PostCategory; factsSnapshot: Record<string, unknown> }
): Promise<Array<{ network: SocialNetwork; content: string }>> {
  const editorialTheme: EditorialTheme | null = resolveEditorialTheme(input.factsSnapshot);
  const query = supabase
    .from("social_style_examples")
    .select("network, content")
    .eq("network", input.network)
    .eq("post_category", input.postCategory)
    .order("created_at", { ascending: false })
    .limit(5);
  const { data, error } = await (editorialTheme ? query.eq("editorial_theme", editorialTheme) : query.is("editorial_theme", null)).returns<
    Array<{ network: SocialNetwork; content: string }>
  >();
  if (error) throw new Error(`Failed loading ${editorialTheme ?? "category"} style examples: ${error.message}`);
  if ((data?.length ?? 0) > 0 || !editorialTheme) return data ?? [];

  const { data: fallbackRows, error: fallbackError } = await supabase
    .from("social_style_examples")
    .select("network, content")
    .eq("network", input.network)
    .eq("post_category", input.postCategory)
    .is("editorial_theme", null)
    .order("created_at", { ascending: false })
    .limit(5)
    .returns<Array<{ network: SocialNetwork; content: string }>>();
  if (fallbackError) throw new Error(`Failed loading fallback style examples: ${fallbackError.message}`);
  return fallbackRows ?? [];
}
