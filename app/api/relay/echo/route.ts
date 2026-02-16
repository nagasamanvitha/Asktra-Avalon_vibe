/**
 * POST /api/relay/echo — simulates an external webhook consumer for testing.
 * In production, this would be your actual webhook endpoint (Slack, Jira, audit system, etc.).
 */
import { NextRequest, NextResponse } from "next/server";
import { appendAsktraEchoEvent } from "@/lib/tools/relay-store";
import type { AsktraRelayEventPayload } from "@/lib/tools/relay-store";

export async function POST(req: NextRequest) {
  try {
    const payload = await req.json() as AsktraRelayEventPayload;
    const result = appendAsktraEchoEvent(payload);
    return NextResponse.json({ ok: true, id: result.id, receivedAt: result.receivedAt });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ detail: msg }, { status: 500 });
  }
}
