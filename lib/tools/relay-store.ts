/**
 * Relay event store — in-memory bus for relayed Asktra reconciliation events.
 * Every reconciliation completion is relayed here; optional webhook can also receive a copy.
 */

const MAX_EVENTS = 100;

export interface AsktraRelayEventPayload {
  type: "asktra.reconciliation.completed";
  timestamp: string;
  repository?: string;
  conflictDetected: boolean;
  policyViolation?: string | null;
  recommendedPatchId: string;
  riskScore: number;
  auditHash: string;
  truthGapFlag: boolean;
  /** Reconciliation metadata */
  reconciliationMeta: {
    inferredVersion: string;
    contradictionCount: number;
    truthGapCount: number;
    sourceCount: number;
    hasRootCause: boolean;
  };
}

export interface StoredAsktraRelayEvent {
  id: string;
  at: string;
  payload: AsktraRelayEventPayload;
}

const events: StoredAsktraRelayEvent[] = [];

let idCounter = 0;

export function appendAsktraRelayEvent(payload: AsktraRelayEventPayload): StoredAsktraRelayEvent {
  const id = `asktra-relay-${Date.now()}-${++idCounter}`;
  const stored: StoredAsktraRelayEvent = {
    id,
    at: new Date().toISOString(),
    payload,
  };
  events.push(stored);
  if (events.length > MAX_EVENTS) events.shift();
  return stored;
}

export function getAsktraRelayEvents(limit = 50): StoredAsktraRelayEvent[] {
  return [...events].reverse().slice(0, limit);
}

// --- External consumer (echo) — events received at POST /api/relay/echo (same payload as real external) ---

const MAX_ECHO = 50;
const echoedEvents: { id: string; receivedAt: string; payload: AsktraRelayEventPayload }[] = [];
let echoCounter = 0;

export function appendAsktraEchoEvent(payload: AsktraRelayEventPayload): { id: string; receivedAt: string } {
  const id = `asktra-echo-${Date.now()}-${++echoCounter}`;
  const receivedAt = new Date().toISOString();
  echoedEvents.push({ id, receivedAt, payload });
  if (echoedEvents.length > MAX_ECHO) echoedEvents.shift();
  return { id, receivedAt };
}

export function getAsktraEchoEvents(limit = 20): { id: string; receivedAt: string; payload: AsktraRelayEventPayload }[] {
  return [...echoedEvents].reverse().slice(0, limit);
}
