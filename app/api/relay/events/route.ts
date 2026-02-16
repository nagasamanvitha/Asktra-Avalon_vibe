/**
 * GET /api/relay/events — returns the last N events from the Asktra Relay event bus.
 * This is the real Relay implementation: every reconciliation completion is stored here.
 */
import { NextResponse } from "next/server";
import { getAsktraRelayEvents } from "@/lib/tools/relay-store";

export async function GET() {
  const limit = 50;
  const events = getAsktraRelayEvents(limit);
  return NextResponse.json({ events, count: events.length });
}
