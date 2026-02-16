/**
 * GET /api/relay/echo/events — returns events received at POST /api/relay/echo (simulated external consumer).
 */
import { NextResponse } from "next/server";
import { getAsktraEchoEvents } from "@/lib/tools/relay-store";

export async function GET() {
  const limit = 20;
  const events = getAsktraEchoEvents(limit);
  return NextResponse.json({ events, count: events.length });
}
