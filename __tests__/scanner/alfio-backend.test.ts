import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockTicketEdition = jest.fn<() => Promise<string>>();

jest.mock("@/flags", () => ({
  devbcnTicketEdition: () => mockTicketEdition(),
}));

jest.mock("next/server", () => ({
  __esModule: true,
  NextResponse: {
    json: (body: unknown, init?: ResponseInit) =>
      new Response(JSON.stringify(body), {
        headers: { "content-type": "application/json" },
        status: init?.status ?? 200,
      }),
  },
}));

describe("alfio-backend & /api/scanner/* routes", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.replaceProperty(process, "env", { ...process.env });
    delete process.env.ALFIO_BASE_URL;
    delete process.env.ALFIO_API_KEY;
    delete process.env.ALFIO_EVENT_NAME;
    mockTicketEdition.mockReset().mockResolvedValue("devbcn-2025");
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it.each(["2025", "2027"])("uses the %s flag for both attendee search and QR check-in", async (edition) => {
    process.env.ALFIO_BASE_URL = "https://alfio.devbcn.com";
    process.env.ALFIO_API_KEY = "test-api-key";
    process.env.ALFIO_EVENT_NAME = "devbcn-2026";
    mockTicketEdition.mockResolvedValue(`devbcn-${edition}`);
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockImplementationOnce(async () => new Response(JSON.stringify({ attendees: [{ uuid: "t-1", firstName: "Anyul", lastName: "Rivas" }] })))
      .mockImplementationOnce(async () => new Response(JSON.stringify({ ticket: null, result: { status: "SUCCESS" } })));
    global.fetch = fetchMock;

    const attendeesRoute = await import("@/app/api/scanner/attendees/route");
    const ticketRoute = await import("@/app/api/scanner/ticket/[ticketIdentifier]/route");
    const results = await attendeesRoute.GET({ nextUrl: new URL("https://devbcn.com/api/scanner/attendees?query=anyul") } as never);
    expect(await results.json()).toMatchObject([{ uuid: "t-1", fullName: "Anyul Rivas" }]);

    const checkIn = await ticketRoute.POST(
      new Request("https://devbcn.com/api/scanner/ticket/t-1", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: "t-1/sig" }),
      }) as never,
      { params: Promise.resolve({ ticketIdentifier: "t-1" }) }
    );
    expect(checkIn.status).toBe(200);

    const upstream = `https://alfio.devbcn.com/admin/api/check-in/event/devbcn-${edition}`;
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`${upstream}/attendees?query=anyul&page=0`, `${upstream}/ticket/t-1`]);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: "ApiKey test-api-key" });
  });

  it("rejects an unsupported flag value before calling Alf.io", async () => {
    mockTicketEdition.mockResolvedValue("devbcn-2026");
    const fetchMock = jest.fn<typeof fetch>();
    global.fetch = fetchMock;

    const { createAlfioBackendClient } = await import("@/lib/scanner/alfio-backend");
    const client = createAlfioBackendClient("https://alfio.devbcn.com");
    await expect(client.manualCheckIn("t-1")).rejects.toThrow("Unsupported DevBcn ticket edition");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("calls Alf.io check-in, payment, revert, search, and badge endpoints", async () => {
    const fetchMock = jest.fn<typeof fetch>();
    global.fetch = fetchMock;

    const { createAlfioBackendClient } = await import("@/lib/scanner/alfio-backend");
    const client = createAlfioBackendClient("https://alfio.devbcn.com");

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ticket: {
            fullName: "Anyul Rivas",
            categoryName: "STAFF",
            additionalInfo: { jobTitle: "Architect", company: "Ingram Micro", tshirtSize: "X-LARGE" },
          },
          result: { status: "OK_READY_TO_BE_CHECKED_IN" },
        }),
        { status: 200 }
      )
    );
    const evaluated = await client.evaluateTicket("t-1", "t-1/sig");
    expect(evaluated.ticket?.jobTitle).toBe("Architect");
    expect(evaluated.ticket?.company).toBe("Ingram Micro");
    expect(evaluated.ticket?.tshirtSize).toBe("X-LARGE");

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ ticket: { fullName: "Anyul Rivas" }, result: { status: "SUCCESS" } }), {
        status: 200,
      })
    );
    await expect(client.checkIn("t-1", "t-1/sig")).resolves.toMatchObject({ result: { status: "SUCCESS" } });

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ticket: null, result: { status: "OK_READY_TO_BE_CHECKED_IN" } }), { status: 200 }));
    await expect(client.confirmOnSitePayment("t-1", "t-1/sig")).resolves.toMatchObject({
      result: { status: "OK_READY_TO_BE_CHECKED_IN" },
    });

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(true), { status: 200 }));
    await expect(client.revertCheckIn("t-1")).resolves.toBe(true);

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          totalPages: 2,
          numPage: 0,
          attendees: [
            {
              uuid: "t-1",
              publicUUID: "pub-1",
              firstName: "Anyul",
              lastName: "Rivas",
              categoryName: "Voluntarios",
              ticketStatus: "CHECKED_IN",
              additionalInfo: {
                company: ["Ingram Micro"],
                "Job Title": ["Architect"],
                tShirtSize: ["X-LARGE"],
              },
            },
          ],
        }),
        { status: 200 }
      )
    );
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          totalPages: 2,
          numPage: 1,
          attendees: [
            {
              uuid: "t-2",
              fullName: "Anyul Two",
              categoryName: "ATTENDEE",
              ticketStatus: "ACQUIRED",
            },
          ],
        }),
        { status: 200 }
      )
    );
    const matched = await client.searchAttendees("anyul");
    expect(matched).toHaveLength(2);
    expect(matched.at(0)?.fullName).toBe("Anyul Rivas");
    expect(matched.at(0)?.status).toBe("CHECKED_IN");
    expect(matched.at(0)?.ticketCategory.name).toBe("Voluntarios");
    expect(matched.at(0)?.jobTitle).toBe("Architect");
    expect(matched.at(0)?.company).toBe("Ingram Micro");
    expect(matched.at(0)?.tshirtSize).toBe("X-LARGE");
    expect(matched.at(1)?.uuid).toBe("t-2");

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(true), { status: 200 }));
    await expect(client.manualCheckIn("t-2")).resolves.toBe(true);

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          attendees: [
            {
              uuid: "t-1",
              fullName: "Anyul Rivas",
              categoryName: "STAFF",
              additionalInfo: { jobTitle: "Architect", company: "Ingram Micro", tshirtSize: "X-LARGE" },
            },
          ],
        }),
        { status: 200 }
      )
    );
    await expect(client.getBadgeContent("t-1")).resolves.toEqual({
      fullName: "Anyul Rivas",
      jobTitle: "Architect",
      company: "Ingram Micro",
      categoryName: "STAFF",
      tshirtSize: "X-LARGE",
      qrPayload: "t-1",
    });
    const lastCallUrl = String(fetchMock.mock.calls.at(-1)?.at(0));
    expect(lastCallUrl).toContain("/attendees?query=t-1&page=0");
    expect(lastCallUrl).not.toContain("qrCode=");
  });

  it("falls back to mock backend client when ALFIO_BASE_URL is unset and handles route handlers", async () => {
    const { getScannerBackendClient } = await import("@/lib/scanner/alfio-backend");
    expect(getScannerBackendClient()).toBeDefined();

    const ticketRoute = await import("@/app/api/scanner/ticket/[ticketIdentifier]/route");
    const manualCheckInRoute = await import("@/app/api/scanner/ticket/[ticketIdentifier]/manual-check-in/route");
    const paymentRoute = await import("@/app/api/scanner/ticket/[ticketIdentifier]/confirm-on-site-payment/route");
    const revertRoute = await import("@/app/api/scanner/ticket/[ticketIdentifier]/revert-check-in/route");
    const badgeRoute = await import("@/app/api/scanner/ticket/[ticketIdentifier]/badge/route");
    const attendeesRoute = await import("@/app/api/scanner/attendees/route");

    const evalRes = await ticketRoute.GET(
      { nextUrl: new URL("https://devbcn.com/api/scanner/ticket/devbcn-101-ready?qrCode=devbcn-101-ready%2Fvalid-hmac-101") } as never,
      { params: Promise.resolve({ ticketIdentifier: "devbcn-101-ready" }) }
    );
    expect(evalRes.status).toBe(200);

    const checkInRes = await ticketRoute.POST(
      new Request("https://devbcn.com/api/scanner/ticket/devbcn-101-ready", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: "devbcn-101-ready/valid-hmac-101" }),
      }) as never,
      { params: Promise.resolve({ ticketIdentifier: "devbcn-101-ready" }) }
    );
    expect(checkInRes.status).toBe(200);

    const badCheckInRes = await ticketRoute.POST(
      new Request("https://devbcn.com/api/scanner/ticket/devbcn-101-ready", {
        method: "POST",
        body: JSON.stringify({}),
      }) as never,
      { params: Promise.resolve({ ticketIdentifier: "devbcn-101-ready" }) }
    );
    expect(badCheckInRes.status).toBe(400);

    const payRes = await paymentRoute.POST(
      new Request("https://devbcn.com/api/scanner/ticket/devbcn-102-pay/confirm-on-site-payment", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: "devbcn-102-pay/valid-hmac-102" }),
      }) as never,
      { params: Promise.resolve({ ticketIdentifier: "devbcn-102-pay" }) }
    );
    expect(payRes.status).toBe(200);

    const revertRes = await revertRoute.POST(
      new Request("https://devbcn.com/api/scanner/ticket/devbcn-101-ready/revert-check-in", {
        method: "POST",
      }) as never,
      { params: Promise.resolve({ ticketIdentifier: "devbcn-101-ready" }) }
    );
    expect(revertRes.status).toBe(200);

    const manualRes = await manualCheckInRoute.POST(
      new Request("https://devbcn.com/api/scanner/ticket/devbcn-101-ready/manual-check-in", {
        method: "POST",
      }) as never,
      { params: Promise.resolve({ ticketIdentifier: "devbcn-101-ready" }) }
    );
    expect(manualRes.status).toBe(200);
    await expect(manualRes.json()).resolves.toBe(true);

    const badgeRes = await badgeRoute.GET(new Request("https://devbcn.com/api/scanner/ticket/devbcn-101-ready/badge") as never, {
      params: Promise.resolve({ ticketIdentifier: "devbcn-101-ready" }),
    });
    expect(badgeRes.status).toBe(200);

    const attendeesRes = await attendeesRoute.GET({
      nextUrl: new URL("https://devbcn.com/api/scanner/attendees?query=Ada"),
    } as never);
    expect(attendeesRes.status).toBe(200);
  });
});
