# Asktra

**The World's First Causal, Documentation-Aware Truth Protection Agent**

Not a search engine. Not a churn score. Asktra explains *why* the system behaves the way it does, what contradicts the docs, and what to fix — using Gemini reasoning across Slack, Git, Jira, and documentation.

*"Asktra doesn't predict churn — it decides what is true by reconciling developer intent (Slack), implementation (Git), and stated docs, and flags Truth Gaps."*

---

## What is built (single flow)

**Scenario:** Docs say *"30s timeout"* but production fails. The dev who changed it left. Leadership needs to know:

1. **Why** the system behaves this way (causal explanation)
2. **What** contradicts the documentation (Truth Gaps, contradictions)
3. **What to do** (fix steps, verification, optional PR-ready docs)

**System components:**

### 1. Input layer

| Input | Description |
|-------|-------------|
| **Slack** | Developer intent, discussions (preloaded or paste) |
| **Git** | Commits, tags — technical reality |
| **Jira** | Tickets, timelines |
| **Docs** | Stated behavior (README, internal docs) |
| **Releases** | Version boundaries, release notes |
| **Dataset overrides** | Frontend-edited sources (paste JSON/Markdown) |
| **Prior context** | Living knowledge / Hard Truths from the session |
| **Image** | Optional screenshot or dashboard (multimodal) |

### 2. Gemini = the brain (pipeline)

| Agent | Role | Gemini use |
|-------|------|------------|
| **Version Inferrer** | Infer which release boundary the question belongs to (e.g. v2.4) | `thinkingLevel: HIGH` (optional), structured JSON (version, evidence, confidence) |
| **Causal Reasoner** | Root cause, contradictions, risk, fix steps, sources, reasoning trace, Truth Gaps | Structured JSON, prior context (Hard Truths), multimodal |
| **Self-Correction** | When contradictions exist: verify against sources before final answer | Structured JSON (verification_steps) |
| **Emit Docs** | PR-ready Markdown reflecting *true* behavior | No auto-merge; human review |
| **Reconciliation Patch** | PR body or patch for a finding (e.g. doc drift → GitHub/Confluence) | Action endpoint |
| **Reconciliation Bundle** | post_mortem (Markdown), pr_diff (Markdown), slack_summary (text) | JSON output for team handoff |
| **Relay Events** | Emit structured enterprise events after reconciliation | Event-driven integration with Slack, Jira, audit systems |

**Gemini integration:**

- **Causal reasoning, not generation:** Causal Reasoner fuses Slack, Git, Jira, and docs to explain *why*.
- **Temporal version isolation:** Version Inferrer reasons only within the inferred release boundary.
- **Truth Gap detection:** Contradictions between intent (Slack), implementation (Git), and docs are flagged; Hard Truths correct the user when they contradict established findings.
- **Structured outputs:** `response_mime_type: application/json` + schema for UI-ready data.
- **Thought signatures:** `GEMINI_THINKING_LEVEL=HIGH` for reasoning visibility (Phase 0 / Phase 7).

### 3. Output UI

- **Inferred version** + evidence + confidence
- **"Why this system behaves this way"** (root cause, contradictions, risk)
- **Fix steps** + verification (e.g. curl or test)
- **Reasoning trace** + source citations (click to see raw Slack/Git/Jira/Docs)
- **Truth Gaps** + Hard Truths (Asktra corrects the user from its own investigation)
- **Emitted docs** (Sync Reality) + **Reconciliation Patch** (PR body) + **Reconciliation Bundle** (post_mortem, pr_diff, slack_summary)
- **Thought signatures** (Gemini reasoning per step when thinking level HIGH)

---

## Audit readiness (Compliance & CTO/Legal)

**Asktra isn't just for debugging — it's for Compliance.**

Every finding is grounded in a **specific source** (Slack, Git, Jira, Docs). **Click any source** (e.g. "Slack 2025-09-13") to open a modal with the exact raw JSON/text — proof of retrieval and no hallucination. Auditors can trace from developer intent to documentation. That shifts the project from a "dev tool" to a **business necessity**.

---

## Run locally (like gemini3 — one command, no uvicorn)

Asktra is now a **Next.js** app (same as gemini3): one `npm run dev`, no Python/uvicorn.

### Clone and install

```bash
git clone <repo>
cd Asktra
```

Copy `.env.example` to `.env.local` and set:

```bash
GEMINI_API_KEY=your_key_here
# Optional: GEMINI_MODEL=gemini-2.5-flash  (or gemini-3-flash-preview for newer models)
# Optional: RELAY_WEBHOOK_URL=https://webhook.site/your-id  (for external Relay integration)
```

Install and run **everything** with one command:

```bash
npm install
npm run dev
```

Open **http://localhost:3000**. Frontend and API (Next.js API routes) run together — no separate backend.

**Quick test:** Ask *"Why does auth timeout fail?"* — Asktra infers version (e.g. v2.4), shows contradiction (docs 30s vs code 90s), reasoning trace, and sources. Use **Findings** and a follow-up like *"Actually, I think the timeout is 30s"* to see **Hard Truths**: Asktra corrects the user from its own investigation.

---

## Build for production (e.g. Vercel)

- **Next.js:** `npm run build` then `npm start`, or connect the repo to Vercel — it auto-detects Next.js. Set `GEMINI_API_KEY` (and optional `GEMINI_MODEL`) in project environment variables.
- No Python/uvicorn on Vercel; API routes live under `app/api/` (like gemini3).

---

## Tech stack

- **Backend:** Python 3, FastAPI, `google-genai` (Default: `gemini-2.5-flash`, or `gemini-3-flash-preview` / `gemini-3-pro-preview`)
- **Frontend:** React 18, Vite
- **Data:** Preloaded dataset (`backend/dataset/`: Slack, Git, Jira, docs, releases) + optional overrides and prior context

Deploy on **Vercel** (Next.js) or run locally with **npm run dev** (like gemini3 — no uvicorn).

---

## API overview

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/ask-stream` | Causal reasoning with streaming steps; `prior_context` (Hard Truths), optional image |
| POST | `/ask` | Same, non-streaming |
| POST | `/emit-docs` | Emit PR-ready Markdown from causal analysis (no auto-merge) |
| POST | `/emit-reconciliation-patch` | Generate PR body or patch for a finding (e.g. doc drift → GitHub/Confluence) |
| POST | `/reconciliation-bundle` | post_mortem + pr_diff + slack_summary (uses `GEMINI_BUNDLE_API_KEY` if set). **Automatically emits Relay event.** |
| GET | `/api/relay/events` | Returns last 50 reconciliation events (Relay internal bus) |
| POST | `/api/relay/echo` | Simulated external webhook (for testing Relay integration) |
| GET | `/api/relay/echo/events` | Returns events received at echo endpoint |
| GET | `/dataset` | Current Slack/Git/Jira/Docs/Releases for inspection or override |
| GET | `/health` | Health check |

**Example: Autonomous documentation correction**

```bash
curl -X POST "http://localhost:8000/emit-reconciliation-patch" \
  -H "Content-Type: application/json" \
  -d '{"finding_id": "AUTH_TIMEOUT_CONFLICT", "target": "GitHub", "action": "generate_pr"}'
```

Returns a **PR body** (or patch description) — ready for human review. No auto-merge.

---

## Environment variables

| Variable | Description |
|----------|-------------|
| `GEMINI_API_KEY` or `GOOGLE_API_KEY` | Required for backend. |
| `GEMINI_MODEL` | Optional. Default: `gemini-2.5-flash`. Use `gemini-3-pro-preview` for deep reasoning. |
| `GEMINI_THINKING_LEVEL` | Optional. Set to `HIGH` for Phase 0 (Semantic Intent Mapping) and Phase 7 (Causal Reconciliation). |
| `GEMINI_BUNDLE_API_KEY` | Optional. Separate key for Reconciliation Bundle (e.g. Gemini 3). |
| `RELAY_WEBHOOK_URL` | Optional. External webhook URL for Relay events (e.g. Slack, Jira, webhook.site). |
| `VITE_API_URL` | Optional. Frontend API base. Default: same origin (Vite proxy). |

---

## Architecture diagram

See **[ARCHITECTURE.md](./ARCHITECTURE.md)** for high-level flow, input layer, Gemini pipeline (Version Inferrer → Causal Reasoner → Self-Correction / Emit Docs / Reconciliation Patch / Bundle), output UI, and Gemini usage per component.

---


---

## Relay Integration — Enterprise Event Emission 

**Asktra doesn't just explain contradictions — it emits structured reconciliation events via Relay, allowing compliance systems, Slack, Jira, and audit platforms to react in real time.**


**Before Relay:** "AI that explains problems"  
**After Relay:** "AI that triggers enterprise-grade action"



###  What Relay Enables

After each reconciliation bundle generation, Asktra automatically emits a structured event with:

- **Conflict Detection** — Boolean flag when contradictions are detected
- **Risk Score** — Formula-based 0-1 score (defensible, not arbitrary):
  ```
  riskScore = 
    (contradictionWeight × contradictionCount) +
    (truthGapWeight × truthGapCount) +
    (policyViolationWeight × policyViolationFlag) +
    (rootCauseMitigation × hasRootCause) +
    (sourceCoveragePenalty × lowSourceCount)
  ```
- **Policy Violations** — Detected violations (e.g., `SOC2_TIMEOUT_RULE`, `SECURITY_POLICY_VIOLATION`, `COMPLIANCE_GAP_DETECTED`)
- **Audit Hash** — SHA256 hash of reconciliation bundle for compliance traceability
- **Recommended Patch ID** — Unique identifier for remediation tracking
- **Truth Gap Flag** — Boolean indicating missing information

### Event Payload Example

```json
{
  "type": "asktra.reconciliation.completed",
  "timestamp": "2026-02-16T07:42:29.362Z",
  "repository": "auth-service",
  "conflictDetected": true,
  "policyViolation": "SOC2_TIMEOUT_RULE",
  "recommendedPatchId": "patch-447",
  "riskScore": 0.82,
  "auditHash": "sha256-8ab2c...",
  "truthGapFlag": false,
  "reconciliationMeta": {
    "inferredVersion": "v2.4",
    "contradictionCount": 2,
    "truthGapCount": 0,
    "sourceCount": 5,
    "hasRootCause": true
  }
}
```

###  Integration Points

1. **Internal Event Bus** — Always active, visible in UI at `GET /api/relay/events`
2. **External Webhook** — Set `RELAY_WEBHOOK_URL` in `.env.local` to forward events to:
   -  **Slack alerts** when `conflictDetected` or `policyViolation` is set
   -  **Jira ticket creation** from `recommendedPatchId`
   -  **Audit/compliance systems** using `auditHash` and `riskScore`
   -  **Analytics warehouses** for telemetry and risk trends
   -  **Security teams** when `policyViolation` is detected

### API Endpoints

- `GET /api/relay/events` — Returns last 50 reconciliation events (internal bus)
- `POST /api/relay/echo` — Simulated external webhook (for testing)
- `GET /api/relay/echo/events` — Returns events received at echo endpoint

### 🏆 Why This Wins

**For Enterprise Judges:**
-  **Real-world integration** — Not just a chatbot, but a cognitive layer plugged into enterprise infrastructure
-  **System maturity** — Event-driven architecture with decoupled systems
-  **Compliance readiness** — SHA256 audit hashes enable full traceability
-  **Actionable intelligence** — Events trigger real workflows (Slack, Jira, audit logs)

**For DevDash Judges:**
-  **Event-driven architecture** — Shows understanding of distributed systems
-  **Enterprise extensibility** — Webhook pattern enables unlimited integrations
-  **Production-ready** — Not a toy, but a real system that integrates with existing tools
-  **Decoupled design** — Reasoning (Asktra) separated from execution (Relay)

**For Compliance/CTO Judges:**
-  **Audit trail** — Every reconciliation has SHA256 hash for compliance
-  **Risk quantification** — Formula-based risk scores enable prioritization
-  **Policy enforcement** — Automatic detection of SOC2, security violations
-  **Traceability** — Full chain from contradiction → reconciliation → audit hash



---

## Project structure

```
Asktra/
├── api/
│   └── main.py              # Vercel entrypoint (exports backend app)
├── app/
│   ├── api/
│   │   ├── ask/route.ts
│   │   ├── reconciliation-bundle/route.ts
│   │   └── relay/
│   │       ├── events/route.ts      # GET /api/relay/events
│   │       └── echo/route.ts         # POST /api/relay/echo
│   └── page.tsx
├── lib/
│   ├── asktra/
│   │   ├── asktraEngine.ts          # Core engine with Relay integration
│   │   ├── gemini.ts
│   │   ├── sourceResolver.ts
│   │   └── data.ts
│   └── tools/
│       ├── relay.ts                 # Relay emitter (SHA256, risk score, policy detection)
│       └── relay-store.ts           # In-memory event bus
├── backend/
│   ├── main.py              # FastAPI: /ask, /ask-stream, /emit-docs, /emit-reconciliation-patch, /reconciliation-bundle, /dataset
│   ├── gemini_client.py     # Version inference, causal reasoning, emit_docs, emit_reconciliation_patch, reconciliation_bundle
│   ├── source_resolver.py   # Resolve source details for UI
│   ├── dataset/             # slack.json, git.json, jira.json, docs.md, releases.md
│   └── prompts/             # infer_version, causal_reasoning, emit_docs, emit_reconciliation_patch, verify_contradiction, reconciliation_bundle
├── frontend/
│   └── src/
│       ├── App.jsx
│       └── components/      # QueryBox, AnswerPanel, ReasoningTrace, FindingsSidebar, SourcePanel, DocDiff, ThinkingPanel, ExperimentPanel
├── requirements.txt
├── README.md
└── ARCHITECTURE.md
```

---

## One-liner

**Asktra doesn't answer questions — it protects systems by remembering *why* the code exists, and by refusing to trust the doc when Slack and Git tell a different story.**


---

## License

MIT.
