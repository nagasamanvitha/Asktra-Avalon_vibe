/**
 * Relay — real implementation: every reconciliation completion is relayed to an internal event bus
 * (always), and optionally to RELAY_WEBHOOK_URL (external consumer).
 * Side-effect only; does not modify API response.
 */
import { appendAsktraRelayEvent } from "./relay-store";
import type { ReconciliationBundle } from "@/lib/asktra/asktraEngine";
import { createHash } from "crypto";

const isDev = typeof process !== "undefined" && process.env.NODE_ENV === "development";

export interface ReconciliationInput {
  inferred_version?: string;
  root_cause?: string;
  contradictions?: string[];
  risk?: string;
  fix_steps?: string[];
  verification?: string;
  sources?: string[];
  truth_gaps?: string[];
}

/**
 * Calculate risk score (0-1) using a formula-based approach.
 * 
 * Formula:
 *   riskScore = 
 *     (contradictionWeight * contradictionCount) +
 *     (truthGapWeight * truthGapCount) +
 *     (policyViolationWeight * policyViolationFlag) +
 *     (rootCauseMitigation * hasRootCause) +
 *     (sourceCoveragePenalty * lowSourceCount)
 * 
 * Rationale:
 * - Contradictions (0.25 each, max 0.75): Direct conflicts between sources indicate
 *   system inconsistency and potential production issues. More contradictions = higher risk.
 * - Truth gaps (0.12 each, max 0.48): Missing information creates uncertainty but is less
 *   severe than active contradictions. Still indicates incomplete understanding.
 * - Policy violations (0.30): Compliance violations are critical and require immediate
 *   attention regardless of other factors.
 * - Root cause mitigation (-0.15): When root cause is identified, risk is reduced because
 *   the problem is understood and can be addressed systematically.
 * - Low source coverage (0.10 if < 3 sources): Fewer sources mean less confidence in
 *   the analysis, increasing uncertainty risk.
 * 
 * Examples:
 * - 1 contradiction, 0 gaps, no violation, root cause found, 5 sources:
 *   0.25 + 0 + 0 - 0.15 + 0 = 0.10 (low risk)
 * - 2 contradictions, 1 gap, violation, no root cause, 2 sources:
 *   0.50 + 0.12 + 0.30 + 0 + 0.10 = 1.02 → clamped to 1.0 (critical risk)
 * - 0 contradictions, 3 gaps, no violation, root cause found, 4 sources:
 *   0 + 0.36 + 0 - 0.15 + 0 = 0.21 (moderate risk)
 * 
 * Final score is clamped to [0, 1].
 */
function calculateRiskScore(
  contradictions: string[] = [],
  truthGaps: string[] = [],
  hasRootCause: boolean,
  sourceCount: number,
  hasPolicyViolation: boolean
): number {
  // Weights (calibrated for enterprise risk assessment)
  const CONTRADICTION_WEIGHT = 0.25;      // Each contradiction is significant
  const TRUTH_GAP_WEIGHT = 0.12;          // Truth gaps indicate uncertainty
  const POLICY_VIOLATION_WEIGHT = 0.30;   // Policy violations are critical
  const ROOT_CAUSE_MITIGATION = -0.15;     // Root cause found reduces risk
  const LOW_SOURCE_PENALTY = 0.10;        // Few sources = less confidence
  
  // Contradiction component (capped at 0.75 for 3+ contradictions)
  const contradictionCount = contradictions.length;
  const contradictionScore = Math.min(contradictionCount * CONTRADICTION_WEIGHT, 0.75);
  
  // Truth gap component (capped at 0.48 for 4+ gaps)
  const truthGapCount = truthGaps.length;
  const truthGapScore = Math.min(truthGapCount * TRUTH_GAP_WEIGHT, 0.48);
  
  // Policy violation component (binary: violation = +0.30)
  const policyViolationScore = hasPolicyViolation ? POLICY_VIOLATION_WEIGHT : 0;
  
  // Root cause mitigation (found = -0.15, reduces risk)
  const rootCauseScore = hasRootCause ? ROOT_CAUSE_MITIGATION : 0;
  
  // Source coverage penalty (fewer than 3 sources = uncertainty)
  const sourceCoverageScore = sourceCount < 3 ? LOW_SOURCE_PENALTY : 0;
  
  // Calculate raw score
  const rawScore = 
    contradictionScore +
    truthGapScore +
    policyViolationScore +
    rootCauseScore +
    sourceCoverageScore;
  
  // Clamp to [0, 1]
  return Math.max(0, Math.min(1, rawScore));
}

/**
 * Detect policy violations from contradictions and risk assessment.
 * Returns policy violation identifier or null.
 */
function detectPolicyViolation(
  contradictions: string[] = [],
  risk: string = "",
  truthGaps: string[] = []
): string | null {
  // Check for common policy violation patterns
  const riskLower = risk.toLowerCase();
  const contradictionsText = contradictions.join(" ").toLowerCase();
  
  // SOC2 timeout rule violations
  if (contradictionsText.includes("timeout") || riskLower.includes("timeout")) {
    return "SOC2_TIMEOUT_RULE";
  }
  
  // Security policy violations
  if (contradictionsText.includes("security") || riskLower.includes("security") || riskLower.includes("vulnerability")) {
    return "SECURITY_POLICY_VIOLATION";
  }
  
  // Compliance gaps
  if (truthGaps.length > 0 && contradictions.length > 2) {
    return "COMPLIANCE_GAP_DETECTED";
  }
  
  // High risk scenarios
  if (contradictions.length >= 3) {
    return "MULTIPLE_CONTRADICTIONS";
  }
  
  return null;
}

/**
 * Generate SHA256 audit hash from reconciliation bundle.
 */
function generateAuditHash(bundle: ReconciliationBundle, input: ReconciliationInput): string {
  const auditData = {
    bundle: {
      post_mortem: bundle.post_mortem,
      pr_diff: bundle.pr_diff,
      slack_summary: bundle.slack_summary,
    },
    input: {
      inferred_version: input.inferred_version,
      contradictions: input.contradictions,
      truth_gaps: input.truth_gaps,
      sources: input.sources,
    },
    timestamp: new Date().toISOString(),
  };
  
  const hash = createHash("sha256");
  hash.update(JSON.stringify(auditData));
  return `sha256-${hash.digest("hex").substring(0, 16)}`;
}

/**
 * Generate a recommended patch ID.
 */
function generatePatchId(): string {
  return `patch-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Relay reconciliation completion event.
 */
export async function relayReconciliation(
  input: ReconciliationInput,
  bundle: ReconciliationBundle,
  repository?: string
): Promise<void> {
  const contradictions = input.contradictions || [];
  const truthGaps = input.truth_gaps || [];
  const conflictDetected = contradictions.length > 0;
  const truthGapFlag = truthGaps.length > 0;
  const hasRootCause = Boolean(input.root_cause && input.root_cause.trim());
  const sourceCount = input.sources?.length || 0;
  
  // Detect policy violation first (needed for risk score calculation)
  const policyViolation = detectPolicyViolation(contradictions, input.risk || "", truthGaps);
  const hasPolicyViolation = policyViolation !== null;
  
  // Calculate risk score using formula-based approach
  const riskScore = calculateRiskScore(
    contradictions,
    truthGaps,
    hasRootCause,
    sourceCount,
    hasPolicyViolation
  );
  
  const auditHash = generateAuditHash(bundle, input);
  const recommendedPatchId = generatePatchId();
  
  const payload = {
    type: "asktra.reconciliation.completed" as const,
    timestamp: new Date().toISOString(),
    repository: repository || undefined,
    conflictDetected,
    policyViolation: policyViolation || null,
    recommendedPatchId,
    riskScore,
    auditHash,
    truthGapFlag,
    reconciliationMeta: {
      inferredVersion: input.inferred_version || "unknown",
      contradictionCount: contradictions.length,
      truthGapCount: truthGaps.length,
      sourceCount: input.sources?.length || 0,
      hasRootCause,
    },
  };

  // 1) Always relay to internal event bus (visible at GET /api/relay/events)
  appendAsktraRelayEvent(payload);

  // 2) Real external integration: POST to RELAY_WEBHOOK_URL (your server, webhook.site, Zapier, etc.)
  const webhookUrl = typeof process !== "undefined" ? process.env.RELAY_WEBHOOK_URL : undefined;
  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (isDev) {
        console.log("[Asktra Relay] ✓ POST to external →", webhookUrl, res.status, res.statusText);
        console.log("[Asktra Relay] Payload:", JSON.stringify(payload, null, 2));
      }
    } catch (error) {
      if (isDev) {
        console.error("[Asktra Relay] ✗ Failed to POST to external webhook:", webhookUrl, error);
      }
    }
  } else {
    if (isDev) {
      console.log("[Asktra Relay] No RELAY_WEBHOOK_URL set. Event stored in internal bus only.");
    }
  }

  // 3) In dev with no webhook: also POST to our echo (simulates external consumer so you see the real flow)
  if (isDev && !webhookUrl) {
    const base =
      (typeof process !== "undefined" && process.env.NEXT_PUBLIC_APP_URL) ||
      (typeof process !== "undefined" && process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : null) ||
      `http://localhost:${typeof process !== "undefined" ? process.env.PORT || 3000 : 3000}`;
    const echoUrl = `${base}/api/relay/echo`;
    await fetch(echoUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {});
    if (isDev) console.log("[Asktra Relay] POST to echo (simulated external) →", echoUrl, payload);
  }
}
