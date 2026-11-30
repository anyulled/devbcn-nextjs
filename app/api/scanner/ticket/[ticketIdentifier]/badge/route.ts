import { NextRequest, NextResponse } from "next/server";
import { getScannerBackendClient } from "@/lib/scanner/alfio-backend";

interface RouteContext {
  params: Promise<{ ticketIdentifier: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext): Promise<NextResponse> {
  try {
    const { ticketIdentifier } = await context.params;
    const badge = await getScannerBackendClient().getBadgeContent(ticketIdentifier);
    return NextResponse.json(badge, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load badge content";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
