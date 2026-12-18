import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export interface BearerAuthOptions {
  allowBareToken?: boolean;
  errorField?: "error" | "message";
  missingSecretStatus?: 401 | 500;
}

export function isAuthorizedToken(token: string | null, expectedToken: string): boolean {
  const safeToken = token ?? "";
  const tokenBuffer = Buffer.from(safeToken);
  const expectedBuffer = Buffer.from(expectedToken);

  if (tokenBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(tokenBuffer, expectedBuffer);
}

export function extractBearerToken(authHeader: string | null, allowBareToken = false): string | null {
  if (!authHeader) {
    return null;
  }

  if (authHeader.startsWith("Bearer ")) {
    return authHeader.substring(7);
  }

  return allowBareToken ? authHeader : null;
}

function buildAuthErrorResponse(text: string, status: number, errorField: "error" | "message"): NextResponse {
  const payload = errorField === "message" ? { message: text } : { error: text };
  return NextResponse.json(payload, { status });
}

export function checkBearerAuth(authHeader: string | null, expectedToken: string | undefined, options: BearerAuthOptions = {}): NextResponse | null {
  const errorField = options.errorField ?? "error";
  const missingSecretStatus = options.missingSecretStatus ?? 500;

  if (!expectedToken) {
    if (missingSecretStatus === 401) {
      return buildAuthErrorResponse("Unauthorized", 401, errorField);
    }

    return buildAuthErrorResponse("Server configuration error: Authentication token not set", 500, errorField);
  }

  const token = extractBearerToken(authHeader, options.allowBareToken ?? false);

  if (!isAuthorizedToken(token, expectedToken)) {
    return buildAuthErrorResponse("Unauthorized", 401, errorField);
  }

  return null;
}
