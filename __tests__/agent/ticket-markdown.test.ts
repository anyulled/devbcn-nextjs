import { describe, expect, it } from "@jest/globals";
import { edition2027 } from "@/config/editions/2027";
import { formatTicketMarkdown } from "@/lib/shared/ticket-markdown";

describe("ticket markdown", () => {
  it("uses the configured sale dates without shifting midnight into the previous day", () => {
    const markdown = formatTicketMarkdown(edition2027);
    expect(markdown).toContain("Blind: 300€ (1 Feb 2027 to 28 Feb 2027)");
    expect(markdown).toContain(edition2027.tickets.url);
  });
});
