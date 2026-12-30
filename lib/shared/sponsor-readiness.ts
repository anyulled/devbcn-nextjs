interface SponsorMaterials {
  logo_url: string | null;
  website: string | null;
  status: string | null;
  contacts: Array<{ email: string | null; user_id: string | null }> | null;
}

export function getSponsorReadiness(input: SponsorMaterials) {
  return {
    logo: Boolean(input.logo_url?.trim()),
    website: Boolean(input.website?.trim()),
    contactConfigured: input.contacts?.some((contact) => Boolean(contact.email?.trim() || contact.user_id)) ?? false,
    publication: input.status ?? "draft",
  };
}

export function sponsorReadinessLabel(input: SponsorMaterials & { cancelled_at: string | null }) {
  if (input.cancelled_at) return "Cancelled";
  const state = getSponsorReadiness(input);
  const missing = [];
  if (!state.logo) missing.push("logo");
  if (!state.website) missing.push("website");
  if (!state.contactConfigured) missing.push("contact");
  if (missing.length) return "Missing " + missing.join(", ");
  return state.publication === "published" ? "Complete" : "Ready for review";
}
