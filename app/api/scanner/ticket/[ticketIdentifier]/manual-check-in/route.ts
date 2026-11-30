import { NextRequest, NextResponse } from "next/server";
import { getScannerBackendClient } from "@/lib/scanner/alfio-backend";

interface RouteContext {
  params: Promise<{ ticketIdentifier: string }>;
}

export async function POST(_request: NextRequest, context: RouteContext): Promise<NextResponse> {
  try {
    const { ticketIdentifier } = await context.params;
    const checkedIn = await getScannerBackendClient().manualCheckIn(ticketIdentifier);
    return NextResponse.json(checkedIn, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to manually check in ticket";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
