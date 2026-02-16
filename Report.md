Asktra

The Cognitive Librarian for Software Systems — powered by Gemini 3

1. Project Overview

Asktra is an AI system designed to protect software systems by reconciling developer intent (Slack), implementation (Git), and stated documentation — not by searching, but by causal reasoning and Truth Gap detection.

Most debugging tools stop at logs or search. Asktra goes further: it infers which release boundary a question belongs to, identifies root cause and contradictions across sources, flags Truth Gaps when sources conflict, and can emit PR-ready docs or reconciliation patches for human review.

At its core, Asktra uses Gemini 3 as a unified reasoning engine to turn fragmented enterprise signals (Slack, Git, Jira, docs, releases) into defensible, source-grounded answers and audit-ready artifacts.

2. Why Asktra Exists

Systems rarely fail because of a single bug. They fail because of:

unresolved contradictions between docs and code,

internal coordination gaps (e.g. “DO NOT MERGE” in Slack vs. Jira “No further action needed”),

release races (e.g. tag cut before a revert),

and decisions made without tracing intent → implementation → documentation.

Asktra exists to bridge the gap between system complexity and human understanding by turning raw Slack, Git, Jira, and docs into causal explanations, fix steps, and reconciliation outputs — with every finding grounded in a specific source.

3. Gemini 3 Integration (Core Technical Contribution)

Asktra is built around a multi-phase pipeline, all powered by Gemini 3.

3.1 Version Inferrer (Gemini 3 Pro / Flash)

Ingests Slack, Git, Jira, docs, and release notes.

Infers which release boundary the question belongs to (e.g. v2.4).

Returns version, evidence, and confidence via structured JSON.

Optional: `GEMINI_THINKING_LEVEL=HIGH` for reasoning visibility (thought signatures).

3.2 Causal Reasoner (Gemini 3)

Takes the inferred version and reasons only within that boundary.

Fuses intent (Slack), implementation (Git), and stated behavior (docs).

Identifies:

root cause,

contradictions (e.g. implementation 90s vs. docs 30s),

risk level,

fix steps and verification (e.g. grep commands),

sources and reasoning_trace,

Truth Gaps (what the model could not confirm when sources conflict).

Uses prior_context (Hard Truths) so Asktra can correct the user when they contradict established findings.

Outputs structured JSON; optional multimodal (e.g. screenshot).

3.3 Self-Correction (optional)

When contradictions exist, verifies against sources before final answer.

Returns verification_steps via structured JSON.

3.4 Emit Docs

Generates PR-ready Markdown reflecting the *true* system state.

No auto-merge; human review only.

3.5 Reconciliation Patch

Given a finding_id and target (e.g. GitHub, Confluence), generates a PR body or patch description.

Ready for human review; no auto-merge.

3.6 Reconciliation Bundle

Returns post_mortem (Markdown), pr_diff (remedy patch), slack_summary (stakeholder text).

Uses optional `GEMINI_BUNDLE_API_KEY` and `GEMINI_BUNDLE_MODEL`.

Enables policy-aware, audit-ready handoff without hard-coded templates.

4. System Architecture Summary

Frontend: Next.js (interactive investigative interface)

AI Layer: Gemini 3 API only (Pro + Flash)

Design Pattern: Multi-phase causal reconciliation with structured outputs

Output Guarantees:

inferred version + evidence + confidence,

root cause, contradictions, risk, fix steps, verification,

Truth Gaps (explicit when sources conflict),

reasoning trace and source citations (click to see raw Slack/Git/Jira/Docs),

reconciliation bundle (post-mortem, PR diff, Slack summary)

Without Gemini 3’s reasoning depth, structured outputs, and multimodal understanding, Asktra does not function.

5. Demonstrated Use Case

Scenario:
User asks: “Why does auth timeout fail?”

Input: Preloaded Slack (dev-backend, security-alerts), Git (commits 8a2f, 7b1e), Jira (AUTH-101, SEC-442), Documentation (Authentication Service Hardening), Release Notes (v2.4, v2.5).

What Asktra does:

Infers version v2.4 with 95% confidence from 6 signals (release notes, Slack, Jira, Git).

Identifies root cause: v2.4 accidentally shipped a temporary 90s timeout (commit 8a2f) intended only for staging; DevSarah’s “DO NOT MERGE TO PROD” was overridden when the v2.4 tag was cut before revert.

Flags contradictions: Implementation (90s) [Git: 8a2f] vs. Documentation (30s) [Docs: Hardening]; Jira AUTH-101 (“No further action needed”) vs. Slack (“DO NOT MERGE TO PROD”); Security Policy (45s) [Slack: SecRob] vs. current v2.4 config (90s).

Surfaces Truth Gap: “It is unclear why Jira AUTH-101 was closed as ‘No further action needed’ despite the explicit ‘DO NOT MERGE’ warning in Slack.”

Returns fix steps: Upgrade to v2.5 (commit 7b1e) or manually revert AUTH_TIMEOUT in services/auth/config.js to 30s/45s; perform production verification per SEC-442.

Verification: grep 'AUTH_TIMEOUT' services/auth/config.js.

Reconciliation Bundle: Post-mortem (Markdown), remedy patch (PR diff reverting to 30s), Slack stakeholder summary.

Proof of retrieval: Every claim links to a source; user can click to see exact raw Slack/Git/Jira/Docs.

Outcome:
A clear, source-grounded explanation and remediation plan instead of guesswork — and audit-ready artifacts (post-mortem, PR diff, Slack summary) for compliance and CTO handoff.

6. Key Differentiators

Not a search engine — a causal reconciliation system

Causal reasoning instead of keyword retrieval

Truth Gap detection when sources conflict (docs vs. code vs. intent)

Hard Truths: Asktra corrects the user when they contradict established findings

Version isolation: reasoning only within inferred release boundary

Transparent reasoning via thought signatures (when GEMINI_THINKING_LEVEL=HIGH)

Single-model architecture using Gemini 3 only

7. Intended Impact

Asktra targets a universal problem across software teams and compliance:

Reduces preventable production incidents and doc–code drift

Improves CTO and compliance confidence (every finding traceable to a source)

Aligns engineering, security, and documentation

Scales from single repo to multi-system environments; audit-ready citations

8. One-Line Pitch

Asktra: Causal, documentation-aware truth protection for software systems, powered by Gemini 3.

Tagline: “Asktra doesn’t answer questions — it protects systems by remembering why the code exists.”

9. Repository Structure (Suggested)
/app                → Next.js frontend and API routes
/lib/asktra         → asktraEngine, gemini, sourceResolver, data
/backend            → dataset (Slack, Git, Jira, docs, releases), prompts, gemini_client, source_resolver
/api                → Vercel FastAPI entry (optional)
/README.md
/ARCHITECTURE.md
/Report.md

10. Final Note

Asktra is intentionally focused on one powerful flow:
turning fragmented Slack, Git, Jira, and docs into a single, defensible causal story — with Truth Gaps, fix steps, and reconciliation artifacts.

This constraint is a feature, not a limitation.
