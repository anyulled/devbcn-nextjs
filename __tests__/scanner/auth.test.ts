import { afterEach, beforeAll, describe, expect, it } from "@jest/globals";
import { webcrypto } from "node:crypto";
import {
  buildScannerSessionCookieOptions,
  createScannerSessionToken,
  isFourDigitPin,
  resolveConfiguredScannerPin,
  resolveScannerSessionSecret,
  SCANNER_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  verifyScannerPin,
  verifyScannerSessionToken,
} from "@/lib/scanner/auth";

describe("scanner auth", () => {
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
    process.env.SCANNER_PIN = originalPin;
    process.env.SCANNER_SESSION_SECRET = originalSecret;
  });

  it("validates 4-digit numeric PINs", () => {
    expect(isFourDigitPin("2026")).toBe(true);
    expect(isFourDigitPin("0000")).toBe(true);
    expect(isFourDigitPin("123")).toBe(false);
    expect(isFourDigitPin("12345")).toBe(false);
    expect(isFourDigitPin("abcd")).toBe(false);
  });

  it("verifies submitted PINs safely without length errors", async () => {
    expect(await verifyScannerPin("2026", "2026")).toBe(true);
    expect(await verifyScannerPin("1999", "2026")).toBe(false);
    expect(await verifyScannerPin("123", "2026")).toBe(false);
    expect(await verifyScannerPin("2026", "longer-secret-pin")).toBe(false);
    expect(await verifyScannerPin("2026", "")).toBe(false);
  });

  it("signs and verifies HMAC session tokens with expiry checks", async () => {
    const now = 1700000000000;
    const secret = "unit-test-secret";
    const token = await createScannerSessionToken(secret, now);

    expect(await verifyScannerSessionToken(token, secret, now + 1000)).toBe(true);
    expect(await verifyScannerSessionToken(token, "wrong-secret", now + 1000)).toBe(false);
    expect(await verifyScannerSessionToken(token, secret, now + SESSION_MAX_AGE_SECONDS * 1000 + 1)).toBe(false);
    expect(await verifyScannerSessionToken(undefined, secret, now)).toBe(false);
    expect(await verifyScannerSessionToken("malformed", secret, now)).toBe(false);
    expect(await verifyScannerSessionToken("abc.deadbeef", secret, now)).toBe(false);
    expect(await verifyScannerSessionToken(`${now + 5000}.zzzz`, secret, now)).toBe(false);
    expect(await verifyScannerSessionToken(token, "", now)).toBe(false);
  });

  it("throws when signing without a secret", async () => {
    await expect(createScannerSessionToken("")).rejects.toThrow("SCANNER_SESSION_SECRET is required");
  });

  it("builds cookie options and resolves defaults", () => {
    expect(SCANNER_COOKIE_NAME).toBe("scanner_session");
    expect(buildScannerSessionCookieOptions(true)).toEqual({
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    process.env.SCANNER_PIN = "4321";
    process.env.SCANNER_SESSION_SECRET = "my-secret";
    expect(resolveConfiguredScannerPin()).toBe("4321");
    expect(resolveScannerSessionSecret()).toBe("my-secret");

    delete process.env.SCANNER_PIN;
    delete process.env.SCANNER_SESSION_SECRET;
    expect(resolveConfiguredScannerPin()).toBe("2026");
    expect(resolveScannerSessionSecret()).toBe("devbcn-scanner-local-dev-secret");
  });
});
