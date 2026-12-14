import type { EditionConfig } from "@/config/editions/types";
import { CURRENT_EDITION } from "@/config/editions";

export function formatTicketMarkdown(edition: EditionConfig): string {
  const dateFormatter = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Etc/GMT-1" });
  const categories = edition.tickets.categories.map(
    (ticket) => `- ${ticket.name}: ${ticket.price} (${dateFormatter.format(ticket.startDate)} to ${dateFormatter.format(ticket.endDate)})`
  );
  return [
    `# DevBcn ${edition.edition} tickets`,
    "",
    Number(edition.edition) < Number(CURRENT_EDITION)
      ? "These ticket phases and prices are from a past edition."
      : "Prices and sale dates depend on the ticket phase. Check the ticket site for current availability.",
    "",
    ...categories,
    "",
    `[Official ticket site](${edition.tickets.url})`,
    "",
  ].join("\n");
}
