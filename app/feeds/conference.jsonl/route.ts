import { getCurrentEditionConfig } from "@/config/editions";
import { generateConferenceOverviewSchema, generateOrganizationSchema } from "@/lib/shared/jsonld";

export function GET(): Response {
  const records = [generateOrganizationSchema(), generateConferenceOverviewSchema(getCurrentEditionConfig())];
  return new Response(`${records.map((record) => JSON.stringify(record)).join("\n")}\n`, {
    headers: { "Content-Type": "application/x-jsonlines; charset=utf-8" },
  });
}
