/** @jest-environment node */

import { describe, expect, it } from "@jest/globals";

import { checkBearerAuth, extractBearerToken, isAuthorizedToken } from "@/lib/server/bearer-auth";

describe("bearer-auth helpers", () => {
  it("compares tokens with constant-time equality", () => {
    expect(isAuthorizedToken("secret-123", "secret-123")).toBe(true);
    expect(isAuthorizedToken("secret-124", "secret-123")).toBe(false);
    expect(isAuthorizedToken("short", "secret-123")).toBe(false);
    expect(isAuthorizedToken(null, "secret-123")).toBe(false);
  });

  it("extracts Bearer or bare tokens according to configuration", () => {
    expect(extractBearerToken("Bearer my-token")).toBe("my-token");
    expect(extractBearerToken("my-token", false)).toBeNull();
    expect(extractBearerToken("my-token", true)).toBe("my-token");
    expect(extractBearerToken(null, true)).toBeNull();
  });

  it("returns configured error responses for missing or invalid secrets", async () => {
    const missing500 = checkBearerAuth("Bearer abc", undefined, { missingSecretStatus: 500, errorField: "error" });
    expect(missing500?.status).toBe(500);
    await expect(missing500?.json()).resolves.toEqual({ error: "Server configuration error: Authentication token not set" });

    const missing401 = checkBearerAuth("Bearer abc", undefined, { missingSecretStatus: 401, errorField: "message" });
    expect(missing401?.status).toBe(401);
    await expect(missing401?.json()).resolves.toEqual({ message: "Unauthorized" });

    const mismatch = checkBearerAuth("Bearer wrong", "expected", { errorField: "error" });
    expect(mismatch?.status).toBe(401);

    expect(checkBearerAuth("Bearer expected", "expected")).toBeNull();
    expect(checkBearerAuth("expected", "expected", { allowBareToken: true })).toBeNull();
  });
});
