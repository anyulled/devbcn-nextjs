import { NextRequest, NextResponse } from "next/server";
import { getScannerBackendClient } from "@/lib/scanner/alfio-backend";

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const query = request.nextUrl.searchParams.get("query") ?? "";
    const attendees = await getScannerBackendClient().searchAttendees(query);
    return NextResponse.json(attendees, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to search attendees";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
