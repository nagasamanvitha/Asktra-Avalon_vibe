# Asktra — Architecture

## High-level flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           USER / ENGINEER / CTO                              │
│  "Why does auth timeout fail?" / "Analyze the v2.4 timeout issue."          │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  INPUT LAYER                                                                 │
│  • Slack (intent)   • Git (implementation)   • Jira (tickets)               │
│  • Docs (stated)    • Releases (versions)    • prior_context (Hard Truths)  │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  GEMINI 3 — CAUSAL RECONCILIATION PIPELINE                                   │
│                                                                              │
│  ┌──────────────────┐    ┌──────────────────────┐    ┌──────────────────┐  │
│  │ VERSION INFERRER   │───▶│ CAUSAL REASONER       │───▶│ SELF-CORRECTION   │  │
│  │ (Gemini 3)         │    │ (Gemini 3)            │    │ (optional)        │  │
│  │                    │    │                        │    │                   │  │
│  │ • Infer release    │    │ • Root cause           │    │ • Verify          │  │
│  │   boundary (v2.4)  │    │ • Contradictions       │    │   contradictions  │  │
│  │ • Evidence+conf.   │    │ • Risk, fix_steps      │    │ • Truth Gaps      │  │
│  │ • responseSchema   │    │ • reasoning_trace      │    │ • responseSchema   │  │
│  │ • thinkingLevel    │    │ • sources, truth_gaps  │    │                   │  │
│  │   HIGH (optional)  │    │ • prior_context        │    │                   │  │
│  └──────────────────┘    └──────────────────────┘    └──────────────────┘  │
│           │                              │                                     │
│           └──────────────────────────────┼────────────────────────────────── │
│                                          ▼                                     │
│  ┌──────────────────┐    ┌──────────────────────┐    ┌──────────────────┐   │
│  │ EMIT DOCS         │    │ RECONCILIATION PATCH  │    │ RECONCILIATION   │   │
│  │ (PR-ready MD)     │    │ (PR body/Confluence)  │    │ BUNDLE            │   │
│  │ • True system     │    │ • finding_id→target   │    │ • post_mortem     │   │
│  │   state           │    │ • No auto-merge       │    │ • pr_diff         │   │
│  │ • No auto-merge   │    │                        │    │ • slack_summary   │   │
│  └──────────────────┘    └──────────────────────┘    └──────────────────┘   │
│                                          │                                    │
│                                          ▼                                    │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │ RELAY — ENTERPRISE EVENT EMISSION                                      │   │
│  │ • Automatic event emission after reconciliation bundle                 │   │
│  │ • Formula-based risk score (contradictions + truth gaps + violations) │   │
│  │ • SHA256 audit hash for compliance traceability                        │   │
│  │ • Policy violation detection (SOC2, security, compliance)             │   │
│  │ • Internal event bus (always) + External webhook (optional)           │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  OUTPUT UI                                                                   │
│  • Inferred version + evidence   • Root cause, contradictions, risk          │
│  • Fix steps, verification       • Reasoning trace, source citations       │
│  • Truth Gaps, Hard Truths       • Emitted docs, reconciliation patch/bundle│
│  • Thought signatures (Gemini reasoning when GEMINI_THINKING_LEVEL=HIGH)    │
│  • Relay event stream (real-time reconciliation events with risk scores)    │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  ENTERPRISE INTEGRATION (via Relay)                                          │
│  • Slack alerts (conflictDetected, policyViolation)                         │
│  • Jira ticket creation (recommendedPatchId)                                │
│  • Audit/compliance systems (auditHash, riskScore)                          │
│  • Analytics warehouses (telemetry, risk trends)                            │
│  • Security teams (policyViolation notifications)                           │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Gemini 3 usage (technical)

| Component        | Model                     | Config / behavior |
|------------------|---------------------------|-------------------|
| Version Inferrer | gemini-2.5-flash (default) or gemini-3-pro-preview | `response_mime_type: application/json`, optional `ThinkingConfig(thinking_level="HIGH")` when `GEMINI_THINKING_LEVEL=HIGH`. Infer release boundary, evidence, confidence. |
| Causal Reasoner  | Same                      | JSON schema (root_cause, contradictions, risk, fix_steps, verification, sources, reasoning_trace, truth_gaps). Prior context (Hard Truths). Multimodal (optional image). |
| Self-Correction  | Same                      | When contradictions exist: `verify_contradiction` → JSON (verification_steps). |
| Emit Docs        | Same                      | Plain Markdown; true system state; no auto-merge. |
| Reconciliation Patch | Same                   | Plain Markdown (PR body / patch). finding_id → GitHub/Confluence. |
| Reconciliation Bundle | Same or GEMINI_BUNDLE_MODEL | JSON (post_mortem, pr_diff, slack_summary). Uses `GEMINI_BUNDLE_API_KEY` if set. |

All agents use **Gemini 2.5 Flash** by default (`gemini-2.5-flash`); set `GEMINI_MODEL` (e.g. `gemini-3-pro-preview`) for deeper reasoning. Structured outputs feed the UI; thought signatures are visible when `GEMINI_THINKING_LEVEL=HIGH`.

## Relay — Enterprise Event-Driven Architecture

**Relay transforms Asktra from "AI that explains problems" into "AI that triggers enterprise-grade action."**

### How Relay Works

1. **Automatic Emission** — After every reconciliation bundle generation, Relay automatically:
   - Calculates risk score using formula-based approach
   - Detects policy violations (SOC2, security, compliance)
   - Generates SHA256 audit hash for compliance traceability
   - Creates unique patch ID for remediation tracking

2. **Risk Score Formula** — Defensible, formula-based calculation:
   ```
   riskScore = 
     (contradictionWeight × contradictionCount) +
     (truthGapWeight × truthGapCount) +
     (policyViolationWeight × policyViolationFlag) +
     (rootCauseMitigation × hasRootCause) +
     (sourceCoveragePenalty × lowSourceCount)
   ```
   - Contradictions: 0.25 each (max 0.75)
   - Truth gaps: 0.12 each (max 0.48)
   - Policy violations: 0.30 (critical)
   - Root cause found: -0.15 (mitigation)
   - Low source count: +0.10 (uncertainty)

3. **Dual Delivery**:
   - **Internal Event Bus** — Always active, visible in UI at `GET /api/relay/events`
   - **External Webhook** — Optional `RELAY_WEBHOOK_URL` forwards to Slack, Jira, audit systems


## Scoring Breakdown

- **Technical (40%):** Real app, Gemini 2.5 Flash, multi-phase pipeline, structured outputs, thought visibility, source-grounded findings, **Relay event-driven architecture**.
- **Impact (20%):** Truth protection for every software system; CTO/Compliance pain; audit-ready citations; **enterprise integration via Relay**.
- **Innovation (30%):** Causal reconciliation + Truth Gaps + Hard Truths + version isolation + **Relay enterprise events** in one flow; not a search engine.
- **Presentation (10%):** Clear problem, 3-min demo, docs, architecture, **Relay UI showing real-time events**.
