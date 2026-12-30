import type { SupabaseClient } from "@supabase/supabase-js";

export async function getSponsorFormOptions(admin: SupabaseClient) {
  const [categories, roles] = await Promise.all([
    admin.from("sponsor_categories").select("id, name").order("name"),
    admin.from("user_roles").select("user_id").eq("role", "global_admin").returns<{ user_id: string }[]>(),
  ]);
  if (categories.error || roles.error) throw new Error("Cannot load sponsorship options", { cause: categories.error ?? roles.error });

  const owners = await Promise.all(
    roles.data.map(async ({ user_id: userId }) => {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error) throw new Error("Cannot load sponsor owner", { cause: error });
      const { user } = data;
      const fullName = user.user_metadata?.full_name;
      const suffix = typeof fullName === "string" && fullName ? ` (${fullName})` : "";
      return { userId, label: user.email ? user.email + suffix : userId };
    })
  );
  return { categories: categories.data, ownerOptions: owners.sort((a, b) => a.label.localeCompare(b.label)) };
}
