import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getScannerBackendClient } from "@/lib/scanner/alfio-backend";

const paymentBodySchema = z.object({
  code: z.string().min(1),
});

interface RouteContext {
  params: Promise<{ ticketIdentifier: string }>;
}

export async function POST(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = paymentBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Missing QR code" }, { status: 400 });
  }

  try {
    const { ticketIdentifier } = await context.params;
    const result = await getScannerBackendClient().confirmOnSitePayment(ticketIdentifier, parsed.data.code);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to confirm payment";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
