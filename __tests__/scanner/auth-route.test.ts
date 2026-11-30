import { afterEach, beforeAll, describe, expect, it, jest } from "@jest/globals";
import { webcrypto } from "node:crypto";

interface CookieCall {
  name: string;
  value: string;
  options: Record<string, unknown>;
}

const recordedCookies: CookieCall[] = [];

jest.mock("next/server", () => ({
  __esModule: true,
  NextResponse: {
    json: (body: unknown, init?: ResponseInit) => {
      const response = new Response(JSON.stringify(body), {
        headers: { "content-type": "application/json" },
        status: init?.status ?? 200,
      });
      Object.defineProperty(response, "cookies", {
        value: {
          set: (name: string, value: string, options: Record<string, unknown>) => {
            recordedCookies.push({ name, value, options });
          },
        },
      });
      return response;
    },
  },
}));

describe("/api/scanner/auth", () => {
  const originalPin = process.env.SCANNER_PIN;
  const originalSecret = process.env.SCANNER_SESSION_SECRET;

  beforeAll(() => {
    if (!globalThis.crypto?.subtle) {
      Object.defineProperty(globalThis, "crypto", {
        value: webcrypto,
        configurable: true,
      });
    }
  });

  afterEach(() => {
    recordedCookies.length = 0;
    process.env.SCANNER_PIN = originalPin;
    process.env.SCANNER_SESSION_SECRET = originalSecret;
  });

  it("rejects malformed PIN payloads with 400", async () => {
    const { POST } = await import("@/app/api/scanner/auth/route");
    const request = new Request("https://www.devbcn.com/api/scanner/auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: "12" }),
    });

    const response = await POST(request as never);
    expect(response.status).toBe(400);
  });

  it("rejects wrong PIN with 401", async () => {
    process.env.SCANNER_PIN = "2026";
    process.env.SCANNER_SESSION_SECRET = "route-secret";

    const { POST } = await import("@/app/api/scanner/auth/route");
    const request = new Request("https://www.devbcn.com/api/scanner/auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: "9999" }),
    });

    const response = await POST(request as never);
    expect(response.status).toBe(401);
    expect(recordedCookies).toHaveLength(0);
  });

  it("sets HttpOnly session cookie on valid PIN and clears it on DELETE", async () => {
    process.env.SCANNER_PIN = "2026";
    process.env.SCANNER_SESSION_SECRET = "route-secret";

    const { POST, DELETE } = await import("@/app/api/scanner/auth/route");
    const loginRequest = new Request("https://www.devbcn.com/api/scanner/auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: "2026" }),
    });

    const loginResponse = await POST(loginRequest as never);
    const loginPayload = (await loginResponse.json()) as { authenticated: boolean };
    expect(loginResponse.status).toBe(200);
    expect(loginPayload.authenticated).toBe(true);
    expect(recordedCookies.at(0)?.name).toBe("scanner_session");
    expect(recordedCookies.at(0)?.value).toContain(".");

    const logoutResponse = await DELETE();
    const logoutPayload = (await logoutResponse.json()) as { authenticated: boolean };
    expect(logoutResponse.status).toBe(200);
    expect(logoutPayload.authenticated).toBe(false);
    expect(recordedCookies.at(1)?.options.maxAge).toBe(0);
  });
});
