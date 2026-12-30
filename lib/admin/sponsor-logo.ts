import sharp from "sharp";
import { createAdminClient } from "@/lib/supabase/admin";

export class InvalidSponsorLogo extends Error {}

export async function uploadNewSponsorLogo(file: FormDataEntryValue | null, sponsorId: string) {
  if (file === null) return null;
  if (!(file instanceof File) || file.size === 0 || file.size > 500 * 1024) throw new InvalidSponsorLogo();
  const formats: Record<string, string> = { "image/png": "png", "image/jpeg": "jpeg", "image/webp": "webp" };
  const format = formats[file.type];
  if (!format) throw new InvalidSponsorLogo();
  const bytes = Buffer.from(await file.arrayBuffer());
  try {
    const image = sharp(bytes, { limitInputPixels: 16_000_000, failOn: "error" });
    const metadata = await image.metadata();
    if (metadata.format !== format) throw new InvalidSponsorLogo();
    await image.raw().toBuffer();
  } catch (error) {
    if (!(error instanceof InvalidSponsorLogo)) console.error("Invalid sponsor logo", error);
    throw new InvalidSponsorLogo();
  }
  const path = `${sponsorId}/logo.${format === "jpeg" ? "jpg" : format}`;
  const storage = createAdminClient().storage.from("sponsor_logos");
  const { error } = await storage.upload(path, bytes, { contentType: file.type });
  if (error) throw error;
  return { path, url: storage.getPublicUrl(path).data.publicUrl };
}

export async function removeNewSponsorLogo(path: string) {
  const { error } = await createAdminClient().storage.from("sponsor_logos").remove([path]);
  if (error) console.error("Failed to clean up sponsor logo", error);
}
