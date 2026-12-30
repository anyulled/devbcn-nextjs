import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

import { adminSponsorSchema } from "@/lib/shared/admin-sponsor-form";

export const sponsorWriteSchema = adminSponsorSchema.extend({
  logo_url: z.union([z.url({ protocol: /^https?$/ }), z.string().regex(/^\/(?![/\\])/), z.literal("")]).optional(),
  version: z.number().int().nonnegative().optional(),
  cancelled: z.boolean().optional(),
});

export async function saveSponsor(data: z.infer<typeof sponsorWriteSchema>, actor: string, id: string, create = false) {
  const admin = createAdminClient();
  const seen = new Set<string>();
  const contacts = data.contacts.flatMap((contact) => {
    const email = contact.email.toLowerCase();
    if (seen.has(email)) return [];
    seen.add(email);
    return [{ email, name: contact.name?.trim() || null }];
  });
  const fields = sponsorFields(data);
  const { data: rows, error } = await admin.rpc("admin_save_sponsorship", {
    p_sponsor_id: id,
    p_expected_version: create ? null : data.version,
    p_fields: fields,
    p_contacts: contacts,
    p_actor: actor,
  });
  if (error) throw error;
  const result = rows?.[0] as { outcome: string; sponsor_id: string; version: number; previous_edition: string | null } | undefined;
  if (!result) throw new Error("Sponsor save returned no result");
  return result;
}

function sponsorFields(data: z.infer<typeof sponsorWriteSchema>) {
  return {
    name: data.name,
    edition: data.edition,
    category_id: data.categoryId,
    max_job_offers_override: data.maxJobOffersOverride,
    status: data.status,
    internal_owner_user_id: optional(data.internalOwnerUserId),
    website: optional(data.website),
    logo_url: optional(data.logo_url),
    description: optional(data.description),
    twitter: optional(data.twitter),
    linkedin: optional(data.linkedin),
    bluesky: optional(data.bluesky),
    instagram: optional(data.instagram),
    ...(data.cancelled === undefined ? {} : { cancelled: data.cancelled }),
  };
}

function optional(value: string | undefined) {
  return value?.trim() || null;
}
