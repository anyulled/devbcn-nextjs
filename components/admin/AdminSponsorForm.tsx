"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, type UseFormRegister, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { adminSponsorSchema, getDefaultValues, parseQuotaOverride, type AdminSponsorValues } from "@/lib/shared/admin-sponsor-form";
import type { AdminSponsorRecord } from "@/lib/admin/sponsors";
import LogoUpload from "@/components/ui/LogoUpload";
import { createClient } from "@/lib/supabase/client";
import { ContactsSection } from "./ContactsSection";

export type { AdminSponsorValues } from "@/lib/shared/admin-sponsor-form";

interface AdminSponsorFormProps {
  sponsor: AdminSponsorRecord;
  categories: Array<{ id: number; name: string }>;
  ownerOptions: Array<{ userId: string; label: string }>;
  submitMode?: "create" | "edit";
  previousSponsors?: Array<
    Pick<AdminSponsorRecord, "id" | "name" | "edition" | "website" | "logo_url" | "description" | "twitter" | "linkedin" | "bluesky" | "instagram">
  >;
}

function FieldError({ message }: Readonly<{ message?: string }>) {
  return message ? <p className="field-error">{message}</p> : null;
}

function GeneralSection({
  register,
  errors,
  logoUrl,
  onLogoChange,
  sponsorId,
  logoFile,
  onFileChange,
}: Readonly<{
  register: UseFormRegister<AdminSponsorValues>;
  errors: FieldErrors<AdminSponsorValues>;
  logoUrl?: string;
  onLogoChange: (url: string | null) => void;
  sponsorId: string | null;
  logoFile: File | null;
  onFileChange: (file: File | null) => void;
}>) {
  return (
    <>
      <div className="form-row">
        <div className="form-group flex-1">
          <label htmlFor="name">Sponsor Name</label>
          <input id="name" {...register("name")} />
          <FieldError message={errors.name?.message} />
        </div>
        <div className="form-group form-group-small">
          <label htmlFor="edition">Edition</label>
          <input id="edition" {...register("edition")} />
          <FieldError message={errors.edition?.message} />
        </div>
      </div>
      <div className="form-row">
        <div className="form-group flex-1">
          <label htmlFor="website">Website</label>
          <input id="website" type="url" {...register("website")} placeholder="https://company.com" />
          <FieldError message={errors.website?.message} />
        </div>
        <div className="form-group flex-1">
          {sponsorId ? (
            <LogoUpload
              sponsorId={sponsorId}
              currentLogoUrl={logoUrl}
              onUploadSuccess={(url) => onLogoChange(url)}
              onRemove={() => onLogoChange(null)}
              supabase={createClient()}
            />
          ) : (
            <div className="form-group">
              <label htmlFor="new-logo">Company Logo</label>
              <input
                id="new-logo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
                ref={(input) => {
                  if (input && !logoFile) input.value = "";
                }}
              />
              <p className="text-muted mb-0">PNG, JPEG or WebP, up to 500 KB.</p>
              {logoUrl && <img src={logoUrl} alt="Logo preview" width={120} />}
              {logoUrl && (
                <button type="button" className="action-button secondary" onClick={() => onFileChange(null)}>
                  Remove logo
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="form-group">
        <label htmlFor="description">Description</label>
        <textarea id="description" {...register("description")} rows={5} />
        <FieldError message={errors.description?.message} />
      </div>
    </>
  );
}

function GovernanceSection({
  register,
  errors,
  categories,
  ownerOptions,
}: Readonly<{
  register: UseFormRegister<AdminSponsorValues>;
  errors: FieldErrors<AdminSponsorValues>;
  categories: AdminSponsorFormProps["categories"];
  ownerOptions: AdminSponsorFormProps["ownerOptions"];
}>) {
  return (
    <div className="form-row">
      <div className="form-group flex-1">
        <label htmlFor="categoryId">Category</label>
        <select id="categoryId" {...register("categoryId", { valueAsNumber: true })}>
          <option value="">Choose a category</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
        <FieldError message={errors.categoryId?.message} />
      </div>
      <div className="form-group flex-1">
        <label htmlFor="maxJobOffersOverride">Job offer limit override</label>
        <input
          id="maxJobOffersOverride"
          type="number"
          min="0"
          step="1"
          placeholder="Category default"
          {...register("maxJobOffersOverride", { setValueAs: parseQuotaOverride })}
        />
        <p className="text-muted mb-0">Leave blank to use the category limit.</p>
        <FieldError message={errors.maxJobOffersOverride?.message} />
      </div>
      <div className="form-group flex-1">
        <label htmlFor="status">Status</label>
        <select id="status" {...register("status")}>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="needs_review">Needs Review</option>
        </select>
        <FieldError message={errors.status?.message} />
      </div>
      <div className="form-group flex-1">
        <label htmlFor="internalOwnerUserId">Internal Owner</label>
        <select id="internalOwnerUserId" {...register("internalOwnerUserId")}>
          <option value="">Unassigned</option>
          {ownerOptions.map((opt) => (
            <option key={opt.userId} value={opt.userId}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function SocialSection({ register, errors }: Readonly<{ register: UseFormRegister<AdminSponsorValues>; errors: FieldErrors<AdminSponsorValues> }>) {
  return (
    <div className="social-grid">
      <div className="form-group">
        <label htmlFor="linkedin">LinkedIn</label>
        <input id="linkedin" {...register("linkedin")} />
        <FieldError message={errors.linkedin?.message} />
      </div>
      <div className="form-group">
        <label htmlFor="twitter">Twitter / X</label>
        <input id="twitter" {...register("twitter")} />
        <FieldError message={errors.twitter?.message} />
      </div>
      <div className="form-group">
        <label htmlFor="bluesky">Bluesky</label>
        <input id="bluesky" {...register("bluesky")} />
        <FieldError message={errors.bluesky?.message} />
      </div>
      <div className="form-group">
        <label htmlFor="instagram">Instagram</label>
        <input id="instagram" {...register("instagram")} />
        <FieldError message={errors.instagram?.message} />
      </div>
    </div>
  );
}

function applyCancellationStatus(next: boolean, previous: boolean, resetStatus: () => void) {
  if (next || previous) resetStatus();
}

function getSubmitLabel(isSubmitting: boolean, submitMode: "create" | "edit") {
  if (isSubmitting) return "Saving...";
  return submitMode === "create" ? "Create Sponsor" : "Save Sponsor";
}

export default function AdminSponsorForm({ sponsor, categories, ownerOptions, submitMode = "edit", previousSponsors = [] }: Readonly<AdminSponsorFormProps>) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [version, setVersion] = useState(sponsor.version);
  const [cancelled, setCancelled] = useState(Boolean(sponsor.cancelled_at));
  const [logoUrl, setLogoUrl] = useState<string | undefined>(sponsor.logo_url ?? undefined);
  const [magicLinkStates, setMagicLinkStates] = useState<Record<string, { isSending: boolean; sendSuccess: boolean; sendError: string | null }>>({});

  const {
    register,
    control,
    reset,
    setValue,
    watch,
    handleSubmit,
    formState: { errors },
  } = useForm<AdminSponsorValues>({ resolver: zodResolver(adminSponsorSchema), defaultValues: getDefaultValues(sponsor) });

  useEffect(() => {
    if (!logoFile) return;
    const preview = URL.createObjectURL(logoFile);
    setLogoUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [logoFile]);

  const handleSendMagicLink = async (email: string) => {
    if (!sponsor.id) return;
    const contactId = `email-${email}`;
    setMagicLinkStates((prev) => ({ ...prev, [contactId]: { isSending: true, sendSuccess: false, sendError: null } }));
    try {
      const response = await fetch(`/api/admin/sponsors/${sponsor.id}/send-magic-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok || data.error) {
        setMagicLinkStates((prev) => ({ ...prev, [contactId]: { isSending: false, sendSuccess: false, sendError: data.error || "Failed" } }));
      } else {
        setMagicLinkStates((prev) => ({ ...prev, [contactId]: { isSending: false, sendSuccess: true, sendError: null } }));
        setTimeout(
          () =>
            setMagicLinkStates((prev) => {
              return Object.fromEntries(Object.entries(prev).filter(([key]) => key !== contactId));
            }),
          3000
        );
      }
    } catch {
      setMagicLinkStates((prev) => ({ ...prev, [contactId]: { isSending: false, sendSuccess: false, sendError: "Network error" } }));
    }
  };

  const onSubmit = async (values: AdminSponsorValues, nextCancelled = cancelled) => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const response = await submitSponsor(
        submitMode,
        sponsor.id,
        { ...values, logo_url: logoFile ? "" : logoUrl, version, cancelled: nextCancelled },
        logoFile
      );
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error || "Failed to update sponsor");
      }
      const payload = (await response.json()) as { sponsorId?: string; version?: number };
      if (submitMode === "create" && payload.sponsorId) {
        router.push(`/admin/sponsors/${payload.sponsorId}`);
        router.refresh();
        return;
      }
      if (payload.version !== undefined) setVersion(payload.version);
      applyCancellationStatus(nextCancelled, cancelled, () => setValue("status", "draft"));
      setCancelled(nextCancelled);
      setSuccessMessage("Sponsor updated successfully.");
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to update sponsor");
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitLabel = getSubmitLabel(isSubmitting, submitMode);
  const edition = watch("edition");
  const reusableSponsors = previousSponsors.filter((previous) => previous.edition < edition);

  return (
    <form onSubmit={handleSubmit((values) => onSubmit(values))} className="sponsor-form-container admin-sponsor-form">
      {errorMessage && <div className="error-alert">{errorMessage}</div>}
      {successMessage && <div className="success-alert">{successMessage}</div>}
      {submitMode === "create" && reusableSponsors.length > 0 && (
        <div className="form-group">
          <label htmlFor="reuse-sponsor">Reuse a previous sponsor profile</label>
          <select
            id="reuse-sponsor"
            defaultValue=""
            onChange={(event) => {
              const previous = previousSponsors.find((item) => item.id === event.target.value);
              if (!previous) {
                reset({ ...getDefaultValues(sponsor), edition });
                setLogoFile(null);
                setLogoUrl(undefined);
                return;
              }
              reset({
                ...getDefaultValues(sponsor),
                edition,
                name: previous.name,
                website: previous.website ?? "",
                logo_url: previous.logo_url ?? "",
                description: previous.description ?? "",
                twitter: previous.twitter ?? "",
                linkedin: previous.linkedin ?? "",
                bluesky: previous.bluesky ?? "",
                instagram: previous.instagram ?? "",
              });
              setLogoFile(null);
              setLogoUrl(previous.logo_url ?? undefined);
            }}
          >
            <option value="">Start from scratch</option>
            {reusableSponsors.map((previous) => (
              <option key={previous.id} value={previous.id}>
                {previous.name} ({previous.edition})
              </option>
            ))}
          </select>
          <p className="text-muted">Copies the profile and logo. Choose the category and add contacts for this edition.</p>
        </div>
      )}
      <GeneralSection
        logoFile={logoFile}
        onFileChange={(file) => {
          setLogoFile(file);
          if (!file) setLogoUrl(undefined);
        }}
        register={register}
        errors={errors}
        logoUrl={logoUrl}
        onLogoChange={(url) => setLogoUrl(url ?? undefined)}
        sponsorId={sponsor.id}
      />
      <GovernanceSection register={register} errors={errors} categories={categories} ownerOptions={ownerOptions} />
      <SocialSection register={register} errors={errors} />
      <ContactsSection
        control={control}
        register={register}
        errors={errors}
        sponsorId={cancelled ? undefined : sponsor.id}
        magicLinkStates={magicLinkStates}
        onSendMagicLink={handleSendMagicLink}
      />
      <div className="form-actions">
        <Link href="/admin/sponsors" className="action-button secondary">
          Back to Sponsors
        </Link>
        {submitMode === "edit" && (
          <button type="button" className="action-button secondary" disabled={isSubmitting} onClick={handleSubmit((values) => onSubmit(values, !cancelled))}>
            {cancelled ? "Restore sponsorship" : "Cancel sponsorship"}
          </button>
        )}
        <button type="submit" className="action-button primary" disabled={isSubmitting}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

async function submitSponsor(mode: "create" | "edit", id: string, values: object, logoFile: File | null) {
  if (mode === "edit")
    return fetch(`/api/admin/sponsors/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
  const body = new FormData();
  body.set("payload", JSON.stringify(values));
  if (logoFile) body.set("logo", logoFile);
  return fetch("/api/admin/sponsors", { method: "POST", body });
}
