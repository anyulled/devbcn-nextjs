import { describe, expect, it } from "@jest/globals";
import { formatPartialTicketId, parseQrPayload } from "@/lib/scanner/qr-payload";

describe("qr-payload", () => {
  it("parses ticketUuid/hmac QR strings", () => {
    expect(parseQrPayload("  abc-123-def/hmac-sig  ")).toEqual({
      ticketIdentifier: "abc-123-def",
      rawCode: "abc-123-def/hmac-sig",
    });
  });

  it("supports bare ticket identifiers without a slash", () => {
    expect(parseQrPayload("ticket-only-id")).toEqual({
      ticketIdentifier: "ticket-only-id",
      rawCode: "ticket-only-id",
    });
  });

  it("returns null for empty or slash-prefixed payloads", () => {
    expect(parseQrPayload("")).toBeNull();
    expect(parseQrPayload("   ")).toBeNull();
    expect(parseQrPayload("/only-hmac")).toBeNull();
  });

  it("formats partial ticket IDs to uppercase 8-char prefix", () => {
    expect(formatPartialTicketId("devbcn-101-ready")).toBe("DEVBCN-1");
    expect(formatPartialTicketId("  abc  ")).toBe("ABC");
    expect(formatPartialTicketId("   ")).toBe("");
  });
});
