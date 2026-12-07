import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { createCheckInApiClient, createHttpCheckInClient, createMockCheckInClient, lookupBadgeTicket } from "@/lib/scanner/api-client";

describe("CheckInApiClient", () => {
  const originalBaseUrl = process.env.NEXT_PUBLIC_SCANNER_API_BASE_URL;
  const originalFetch = global.fetch;

  afterEach(() => {
    process.env.NEXT_PUBLIC_SCANNER_API_BASE_URL = originalBaseUrl;
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("evaluates, checks in, and reverts mock tickets", async () => {
    const client = createMockCheckInClient();

    const ready = await client.evaluateTicket("devbcn-101-ready", "devbcn-101-ready/valid-hmac-101");
    expect(ready.result.status).toBe("OK_READY_TO_BE_CHECKED_IN");

    const checkedIn = await client.checkIn("devbcn-101-ready", "devbcn-101-ready/valid-hmac-101");
    expect(checkedIn.result.status).toBe("SUCCESS");

    const already = await client.evaluateTicket("devbcn-101-ready", "devbcn-101-ready/valid-hmac-101");
    expect(already.result.status).toBe("ALREADY_CHECK_IN");

    expect(await client.revertCheckIn("devbcn-101-ready")).toBe(true);
    expect(await client.revertCheckIn("devbcn-101-ready")).toBe(false);

    const readyAgain = await client.evaluateTicket("devbcn-101-ready", "devbcn-101-ready/valid-hmac-101");
    expect(readyAgain.result.status).toBe("OK_READY_TO_BE_CHECKED_IN");

    expect(await client.manualCheckIn("devbcn-101-ready")).toBe(true);
    expect(await client.manualCheckIn("devbcn-101-ready")).toBe(false);
    expect(await client.revertCheckIn("devbcn-101-ready")).toBe(true);
  });

  it("handles MUST_PAY payment confirmation and error states", async () => {
    const client = createMockCheckInClient();

    const mustPay = await client.evaluateTicket("devbcn-102-pay", "devbcn-102-pay/valid-hmac-102");
    expect(mustPay.result.status).toBe("MUST_PAY");
    expect(mustPay.result.dueAmount).toBe(199);

    const paid = await client.confirmOnSitePayment("devbcn-102-pay", "devbcn-102-pay/valid-hmac-102");
    expect(paid.result.status).toBe("OK_READY_TO_BE_CHECKED_IN");

    const badSig = await client.evaluateTicket("devbcn-101-ready", "devbcn-101-ready/wrong");
    expect(badSig.result.status).toBe("INVALID_TICKET_CODE");

    const cancelled = await client.evaluateTicket("devbcn-104-cancelled", "devbcn-104-cancelled/valid-hmac-104");
    expect(cancelled.result.status).toBe("INVALID_TICKET_STATE");

    const notFound = await client.evaluateTicket("missing-id", "missing-id/hmac");
    expect(notFound.result.status).toBe("TICKET_NOT_FOUND");

    const emptyCode = await client.evaluateTicket("", "");
    expect(emptyCode.result.status).toBe("EMPTY_TICKET_CODE");
  });

  it("searches attendees and builds badge content", async () => {
    const client = createMockCheckInClient();

    const all = await client.searchAttendees("");
    expect(all.length).toBeGreaterThanOrEqual(4);

    const filtered = await client.searchAttendees("lovelace");
    expect(filtered).toHaveLength(1);
    expect(filtered.at(0)?.uuid).toBe("devbcn-101-ready");

    const badge = await client.getBadgeContent("devbcn-101-ready");
    expect(badge).toEqual({
      fullName: "Ada Lovelace",
      jobTitle: "Architect",
      company: "Analytical Engines Ltd",
      categoryName: "ATTENDEE",
      tshirtSize: "MEDIUM",
      qrPayload: "devbcn-101-ready/valid-hmac-101",
    });
    expect(await client.getBadgeContent("missing")).toBeNull();
  });

  it("looks up bare badge UUIDs by exact match without changing ticket state", async () => {
    const target = {
      id: 2,
      uuid: "00000000-0000-4000-8000-000000000001",
      publicUuid: "public-2",
      status: "CHECKED_IN" as const,
      eventId: 1,
      ticketsReservationId: "RES-2",
      fullName: "Checked In Attendee",
      email: "checked@example.com",
      ticketCategory: { name: "ATTENDEE" },
      ticketReservation: {},
    };
    const searchAttendees = jest
      .fn<(query: string) => Promise<readonly (typeof target)[]>>()
      .mockResolvedValue([{ ...target, uuid: "00000000-0000-4000-8000-000000000002", publicUuid: "public-other", fullName: "Other Attendee" }, target]);

    const result = await lookupBadgeTicket({ searchAttendees }, target.uuid);
    expect(searchAttendees).toHaveBeenCalledWith(target.uuid);
    expect(result).toMatchObject({
      ticket: { fullName: "Checked In Attendee" },
      result: { status: "ALREADY_CHECK_IN" },
    });
    await expect(lookupBadgeTicket({ searchAttendees }, target.publicUuid)).resolves.toMatchObject({
      ticket: { fullName: "Checked In Attendee" },
      result: { status: "ALREADY_CHECK_IN" },
    });
    expect(await lookupBadgeTicket({ searchAttendees }, "missing-uuid")).toMatchObject({
      ticket: null,
      result: { status: "TICKET_NOT_FOUND" },
    });
  });

  it("calls HTTP endpoints and surfaces non-OK responses", async () => {
    const fetchMock = jest.fn<typeof fetch>();
    global.fetch = fetchMock;

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ticket: null, result: { status: "OK_READY_TO_BE_CHECKED_IN" } }), { status: 200 }));
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ticket: null, result: { status: "SUCCESS" } }), { status: 200 }));
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(true), { status: 200 }));
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ticket: null, result: { status: "OK_READY_TO_BE_CHECKED_IN" } }), { status: 200 }));
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(true), { status: 200 }));
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200 }));
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(null), { status: 200 }));
    fetchMock.mockResolvedValueOnce(new Response("Backend unavailable", { status: 503 }));

    const httpClient = createHttpCheckInClient("https://scanner-api.devbcn.com/");
    await expect(httpClient.evaluateTicket("id1", "id1/sig")).resolves.toMatchObject({
      result: { status: "OK_READY_TO_BE_CHECKED_IN" },
    });
    await expect(httpClient.checkIn("id1", "id1/sig")).resolves.toMatchObject({ result: { status: "SUCCESS" } });
    await expect(httpClient.manualCheckIn("id1")).resolves.toBe(true);
    await expect(httpClient.confirmOnSitePayment("id1", "id1/sig")).resolves.toMatchObject({
      result: { status: "OK_READY_TO_BE_CHECKED_IN" },
    });
    await expect(httpClient.revertCheckIn("id1")).resolves.toBe(true);
    await expect(httpClient.searchAttendees("ada")).resolves.toEqual([]);
    await expect(httpClient.getBadgeContent("id1")).resolves.toBeNull();
    await expect(httpClient.evaluateTicket("id1", "id1/sig")).rejects.toThrow("Backend unavailable");
  });

  it("selects mock vs HTTP adapter based on NEXT_PUBLIC_SCANNER_API_BASE_URL", () => {
    delete process.env.NEXT_PUBLIC_SCANNER_API_BASE_URL;
    expect(createCheckInApiClient()).toBeDefined();

    process.env.NEXT_PUBLIC_SCANNER_API_BASE_URL = "https://scanner-api.devbcn.com";
    expect(createCheckInApiClient()).toBeDefined();
  });
});
