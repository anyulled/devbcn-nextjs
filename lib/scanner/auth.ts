export const SCANNER_COOKIE_NAME = "scanner_session";
export const SCANNER_UNLOCK_STORAGE_KEY = "devbcn_scanner_unlocked";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

const FOUR_DIGIT_PIN_PATTERN = /^\d{4}$/;

function encodeUtf8(value: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(new TextEncoder().encode(value));
}

export function isFourDigitPin(pin: string): boolean {
  return FOUR_DIGIT_PIN_PATTERN.test(pin);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const byteLength = hex.length / 2;
  return Uint8Array.from({ length: byteLength }, (_, index) => {
    const start = index * 2;
    return Number.parseInt(hex.slice(start, start + 2), 16);
  });
}

function constantTimeEqualBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) {
    return false;
  }
  const diff = left.reduce((acc, value, index) => acc | (value ^ (right.at(index) ?? 0)), 0);
  return diff === 0;
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", encodeUtf8(value));
  return new Uint8Array(digest);
}

async function signHmacSha256(payload: string, secret: string): Promise<Uint8Array> {
  const key = await globalThis.crypto.subtle.importKey("raw", encodeUtf8(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await globalThis.crypto.subtle.sign("HMAC", key, encodeUtf8(payload));
  return new Uint8Array(signature);
}

export async function verifyScannerPin(submittedPin: string, expectedPin: string): Promise<boolean> {
  if (!isFourDigitPin(submittedPin) || expectedPin.length === 0) {
    return false;
  }
  const [submittedHash, expectedHash] = await Promise.all([sha256Bytes(submittedPin), sha256Bytes(expectedPin)]);
  return constantTimeEqualBytes(submittedHash, expectedHash);
}

export async function createScannerSessionToken(secret: string, nowMs = Date.now()): Promise<string> {
  if (secret.length === 0) {
    throw new Error("SCANNER_SESSION_SECRET is required");
  }
  const expiresAtMs = nowMs + SESSION_MAX_AGE_SECONDS * 1000;
  const payload = String(expiresAtMs);
  const signature = await signHmacSha256(payload, secret);
  return `${payload}.${toHex(signature)}`;
}

export async function verifyScannerSessionToken(token: string | undefined, secret: string, nowMs = Date.now()): Promise<boolean> {
  if (!token || secret.length === 0) {
    return false;
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return false;
  }
  const [expiresRaw, signatureHex] = parts;
  if (!/^\d+$/.test(expiresRaw)) {
    return false;
  }
  const expiresAtMs = Number(expiresRaw);
  if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs <= nowMs) {
    return false;
  }
  const providedBytes = fromHex(signatureHex);
  if (!providedBytes) {
    return false;
  }
  const expectedBytes = await signHmacSha256(expiresRaw, secret);
  return constantTimeEqualBytes(providedBytes, expectedBytes);
}

export function resolveScannerSessionSecret(): string {
  const configured = process.env.SCANNER_SESSION_SECRET?.trim() ?? "";
  if (configured.length > 0) {
    return configured;
  }
  if (process.env.NODE_ENV !== "production") {
    return "devbcn-scanner-local-dev-secret";
  }
  return "";
}

export function resolveConfiguredScannerPin(): string {
  const configured = process.env.SCANNER_PIN?.trim() ?? "";
  if (configured.length > 0) {
    return configured;
  }
  if (process.env.NODE_ENV !== "production") {
    return "2026";
  }
  return "";
}

export function buildScannerSessionCookieOptions(isProduction: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProduction,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}
