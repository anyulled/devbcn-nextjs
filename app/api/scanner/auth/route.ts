import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildScannerSessionCookieOptions,
  createScannerSessionToken,
  resolveConfiguredScannerPin,
  resolveScannerSessionSecret,
  SCANNER_COOKIE_NAME,
  verifyScannerPin,
} from "@/lib/scanner/auth";

const pinPayloadSchema = z.object({
  pin: z.string().regex(/^\d{4}$/),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = pinPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ authenticated: false, error: "Invalid PIN format" }, { status: 400 });
  }

  const configuredPin = resolveConfiguredScannerPin();
  const sessionSecret = resolveScannerSessionSecret();
  if (configuredPin.length === 0 || sessionSecret.length === 0) {
    return NextResponse.json({ authenticated: false, error: "Scanner authentication is not configured" }, { status: 500 });
  }

  const isValid = await verifyScannerPin(parsed.data.pin, configuredPin);
  if (!isValid) {
    return NextResponse.json({ authenticated: false, error: "Invalid PIN" }, { status: 401 });
  }

  const token = await createScannerSessionToken(sessionSecret);
  const response = NextResponse.json({ authenticated: true }, { status: 200 });
  response.cookies.set(SCANNER_COOKIE_NAME, token, buildScannerSessionCookieOptions(process.env.NODE_ENV === "production"));
  return response;
}

export async function DELETE(): Promise<NextResponse> {
  const response = NextResponse.json({ authenticated: false }, { status: 200 });
  response.cookies.set(SCANNER_COOKIE_NAME, "", {
    ...buildScannerSessionCookieOptions(process.env.NODE_ENV === "production"),
    maxAge: 0,
  });
  return response;
}
