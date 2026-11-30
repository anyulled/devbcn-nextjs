import { afterEach, beforeAll, describe, expect, it } from "@jest/globals";
import { webcrypto } from "node:crypto";
import type { NextRequest } from "next/server";
import { createScannerSessionToken, SCANNER_COOKIE_NAME } from "@/lib/scanner/auth";
import { proxy } from "@/proxy";

function buildMockRequest(url: string, sessionCookie?: string): NextRequest {
  return {
    nextUrl: new URL(url),
    url,
    cookies: {
      get: (name: string) => {
        if (name === SCANNER_COOKIE_NAME && sessionCookie) {
          return { name, value: sessionCookie };
        }
        return undefined;
      },
      getAll: () => [],
    },
  } as unknown as NextRequest;
}

describe("proxy scanner route protection", () => {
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
    process.env.SCANNER_SESSION_SECRET = originalSecret;
  });

  it("redirects unauthenticated /scanner requests to /scanner/login", async () => {
    process.env.SCANNER_SESSION_SECRET = "proxy-test-secret";
    const response = await proxy(buildMockRequest("https://www.devbcn.com/scanner"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://www.devbcn.com/scanner/login");
  });

  it("allows authenticated /scanner requests and redirects /scanner/login to /scanner", async () => {
    process.env.SCANNER_SESSION_SECRET = "proxy-test-secret";
    const token = await createScannerSessionToken("proxy-test-secret");

    const scannerResponse = await proxy(buildMockRequest("https://www.devbcn.com/scanner", token));
    expect(scannerResponse.status).toBe(200);

    const loginResponse = await proxy(buildMockRequest("https://www.devbcn.com/scanner/login", token));
    expect(loginResponse.status).toBe(307);
    expect(loginResponse.headers.get("location")).toBe("https://www.devbcn.com/scanner");
  });

  it("allows /scanner/login and /api/scanner/auth when unauthenticated, and blocks other /api/scanner/*", async () => {
    process.env.SCANNER_SESSION_SECRET = "proxy-test-secret";

    const loginResponse = await proxy(buildMockRequest("https://www.devbcn.com/scanner/login"));
    expect(loginResponse.status).toBe(200);

    const authApiResponse = await proxy(buildMockRequest("https://www.devbcn.com/api/scanner/auth"));
    expect(authApiResponse.status).toBe(200);

    const protectedApiResponse = await proxy(buildMockRequest("https://www.devbcn.com/api/scanner/tickets"));
    expect(protectedApiResponse.status).toBe(401);

    const token = await createScannerSessionToken("proxy-test-secret");
    const authorizedApiResponse = await proxy(buildMockRequest("https://www.devbcn.com/api/scanner/tickets", token));
    expect(authorizedApiResponse.status).toBe(200);
  });
});
