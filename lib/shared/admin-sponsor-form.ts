import type { AdminSponsorRecord } from "@/lib/admin/sponsors";
import { z } from "zod";

export const sponsorContactSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  name: z.string().trim().max(255, "Name is too long").optional().or(z.literal("")),
});

export type SponsorContact = z.infer<typeof sponsorContactSchema>;

export const adminSponsorSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(255, "Name is too long"),
  edition: z
    .string()
    .trim()
    .regex(/^20\d{2}$/, "Enter a four-digit edition year"),
  categoryId: z.number().int().positive("Choose a category"),
  maxJobOffersOverride: z.number().int().min(0).max(2147483647).nullable(),
  status: z.enum(["draft", "published", "needs_review"]),
  internalOwnerUserId: z.string().uuid().optional().or(z.literal("")),
  website: z
    .url({ protocol: /^https?$/ })
    .optional()
    .or(z.literal("")),
  logo_url: z.string().optional(),
  description: z.string().max(2000, "Description cannot exceed 2000 characters").optional().or(z.literal("")),
  twitter: z.string().max(255).optional().or(z.literal("")),
  linkedin: z.string().max(255).optional().or(z.literal("")),
  bluesky: z.string().max(255).optional().or(z.literal("")),
  instagram: z.string().max(255).optional().or(z.literal("")),
  contacts: z.array(sponsorContactSchema),
});

export type AdminSponsorValues = z.infer<typeof adminSponsorSchema>;

function toInputValue(value: string | null | undefined) {
  return value ?? "";
}

export function getContactDefaults(contacts: AdminSponsorRecord["contacts"]) {
  return (
    contacts
      ?.filter((contact): contact is NonNullable<typeof contact> => typeof contact?.email === "string" && contact.email.trim().length > 0)
      .map((contact) => ({
        email: toInputValue(contact.email).trim(),
        name: toInputValue(contact.name).trim(),
      })) ?? []
  );
}

export function getDefaultValues(sponsor: AdminSponsorRecord): AdminSponsorValues {
  return {
    name: sponsor.name,
    edition: sponsor.edition,
    categoryId: sponsor.category_id ?? 0,
    maxJobOffersOverride: sponsor.max_job_offers_override ?? null,
    status: sponsor.status ?? "draft",
    internalOwnerUserId: toInputValue(sponsor.internal_owner_user_id),
    website: toInputValue(sponsor.website),
    logo_url: toInputValue(sponsor.logo_url),
    description: toInputValue(sponsor.description),
    twitter: toInputValue(sponsor.twitter),
    linkedin: toInputValue(sponsor.linkedin),
    bluesky: toInputValue(sponsor.bluesky),
    instagram: toInputValue(sponsor.instagram),
    contacts: getContactDefaults(sponsor.contacts),
  };
}

export function parseQuotaOverride(value: string | number | null | undefined) {
  return value === "" || value == null ? null : Number(value);
}
