# Orchestration, model selection, and review contract

## Harness-independent delegation

Discover what your active environment supports before launching any worker:

- **T3 Code.** Call `orchestrator_capabilities` once per thread before the first `delegate_task`. Pass model and thinking/reasoning effort in `target.options` only for options that `orchestrator_capabilities` actually exposes. Never invent model IDs. Use a fresh `delegate_task` for each review round rather than replying to an older review thread.
- **Native subagent harnesses (Claude Code, Antigravity, Codex, OpenCode).** Inspect configured subagent types and allowed models. Delegate read-only exploration, slice drafting, and independent review using the harness's native subagent mechanism.
- **Single-agent harness (no subagent tool available).** Keep the exact same phase separation sequentially:
  1. Write exploration notes with verified `path:line` citations to a temporary scratch file.
  2. Draft the document (or slice by slice for large modules) from those notes plus targeted code reads.
  3. Switch explicitly to Reviewer mode: re-read the draft against the checklist below and spot-check cited files directly from disk before fixing findings and presenting to the user.

### Concurrency, context budget, and state discipline

- **Concurrency cap.** Run up to **3 parallel workers** for read-only exploration only. Run all writing, fixing, and review tasks **sequentially (1 at a time)**.
- **200k token ceiling (workers and coordinator).** Keep every worker session under 200k total tokens. Target **80k to 150k tokens per worker** so you avoid both long-context cost spikes and the 20k to 40k startup overhead of over-splitting into tiny micro-tasks. Protect the coordinator too: workers write to disk and return a 5-line receipt only, never full drafts or raw code dumps. For multi-module work, start a fresh coordinator session or compact between modules.
- **Deterministic pre-scan first.** Before launching any worker, run local shell commands (`rg`, file listings, `git status`) to build the exact file manifest. Pass exact file paths (and line ranges for large files) in worker briefs so workers never waste turns searching the repository.
- **Skip explorers on small scopes.** When a module touches fewer than roughly 15 relevant source files, skip the Explorer phase completely and send one Writer directly with the file manifest. Use parallel Explorers (up to 3) only for medium, large, or cross-layer scopes.
- **Single compact handoff ledger.** Keep one scratch ledger per run (`<scratch>/run-state.md`, capped under ~150 lines) holding the ordered task queue, locked rule IDs, 2-line completion notes, and open blockers. Update task rows in place instead of appending verbose logs. When explorers produce heavy notes on a large module, store them in small per-area files (`<scratch>/explore-<area>.md`) referenced from the ledger so each writer loads only its own area.
- **Adaptive sequential dispatch.** The coordinator owns `run-state.md`, dispatches one worker at a time in the order that best fits current findings, and reorders or splits remaining tasks when a step uncovers new dependencies.
- **Incremental updates.** When updating an existing document after code changes, run `git diff <recorded-sha>..HEAD` on the module paths first and patch only the affected sections instead of re-exploring and rewriting the full document.
- **Zero-token checks before LLM review.** Run local checks (`fmt`, `lint`, relative links, Mermaid static syntax check, rule ID uniqueness, and Section 4 vs Section 14 traceability) before dispatching the Reviewer. Spend reviewer tokens only on semantic accuracy.
- **Quota fallback and provider spreading.** Spread roles across available providers when possible so no single provider bucket exhausts early. If a provider returns a rate limit, quota error, or capacity failure, stop calling that provider immediately and switch to another available provider in the same tier. Never silently drop a review pass. Report any blocked step honestly.

### Compact handoff ledger (`run-state.md`)

Keep the shared ledger short and overwrite status in place:

```markdown
# Run state: <module or system>
Base commit: <sha> | Uncommitted changes: <yes/no> | Target lang: <lang>
Output file: <target path> | Scratch dir: <scratch path>

## File manifest and explorer notes
- Area A (<paths>): <scratch/explore-a.md or "direct read">
- Area B (<paths>): <scratch/explore-b.md>

## Task queue (execute sequentially, target 80k-150k tokens each)
| ID | Task | Owner/Slice | RN range | Status | Notes (max 2 lines) |
| --- | --- | --- | --- | --- | --- |
| T1 | Draft sections 1-4 | Slice A | RN-MOD-01..25 | done | 180 lines; 1 open question on retry cap |
| T2 | Draft sections 5-8 | Slice B | none | next | Depends on entity names from T1 |

## Open questions and blockers
- <concise item with path:line>
```

## Role, model tier, and thinking-level matrix

Match thinking effort to the real cognitive work of each role. High thinking effort on a mechanical file scan wastes budget and latency; Low thinking effort on a security or permission audit misses contradictions.

| Role | Scope of work | Optimal thinking level | Multi-provider model options (pick from harness catalog) |
| --- | --- | --- | --- |
| **Coordinator** | Phase 0 discovery, deterministic file manifest, `run-state.md` ledger, adaptive task ordering, assembly, user handover | **Medium** by default (**Low** for tiny incremental diffs). **High** only for full-system arc42 architecture or resolving cross-module contradictions | Main session model (Claude Sonnet, GPT 6.1 Sol, Google Gemini Pro or Neon; Google **Hydrogen** at `medium` for small modules under 15 files and incremental updates) |
| **Explorer** (read-only, up to 3 parallel; skip if <15 files) | Read assigned files from the manifest (contracts, migrations, seeds, jobs, UI routes, tests, legacy specs). Write compact notes with exact `path:line` | **Low** by default for standard extraction (**Minimal** for mechanical file/route inventories; **High** on OpenCode-Go DeepSeek v4.1 Flash 1214 when tracing permissions, state machines, or cross-file side effects) | **OpenCode-Go DeepSeek v4.1 Flash 1214 (`low` default; `high` for complex logic)** (preferred lowest-cost default when available), Google **Hydrogen**, Google Gemini Flash or Flash-Lite, Anthropic Haiku, Luna |
| **Writer** (sequential, 1 at a time) | Draft module doc, a module slice, or a system doc; apply accepted review fixes | **High** by default on OpenCode-Go DeepSeek v4.1 Flash 1214 (drop to **Low** only for trivial/mundane edits such as renaming instances across multiple files or simple mechanical fixes). On Hydrogen/Sonnet/Sol: **Low** by default, **Medium** only for complex business rules, lifecycles, handover guidance, or system architecture | **OpenCode-Go DeepSeek v4.1 Flash 1214 (`high` default)** (preferred lowest-cost main worker when available), Google **Hydrogen**, Anthropic **Sonnet 5.5**, OpenAI **GPT 6.1 Sol (`low`)** (escalate to `medium` or Gemini Pro/Neon only when complexity requires it) |
| **Reviewer** (read-only, sequential, 1 at a time; risk-tiered) | Independent semantic verification of claims, `path:line`, permissions, state machines, ER entities, tests, and style (after local static checks pass) | Skip separate Reviewer on tiny diffs (<100 lines). **Low** for simple CRUD/low-risk modules (100% critical paths + ~30% spot-check). **Medium** for standard modules. **High** strictly for security, auth, permissions, concurrency, payments, clinical or regulated data, and cross-system audits | Cross-family model: OpenAI GPT 6.1 Sol (`low`, `medium`, or `high`), Google Gemini Pro or Neon (`low`, `medium`, or `high`), Anthropic Sonnet (`low` or `medium`), or Hydrogen (`low` for simple CRUD) |
| **Cross-Section Auditor** (only if sharded review did not cover the assembled doc) | Verify assembled document for cross-slice consistency (Section 3 vs Section 8 alignment, narrative flow, shared terminology) after local scripts check IDs, links, and syntax | **Medium** | Same tier as Reviewer (prefer different family from Writers) |

### Risk-tiered review rules

Match review depth and thinking effort to the real risk of the change so you do not overspend on routine edits:

- **Tiny incremental diff (under ~100 lines changed in `git diff`).** Skip the separate Reviewer subagent. The Coordinator verifies the patched doc lines directly against `git diff` and runs local static checks.
- **Low-risk or simple CRUD module.** Dispatch a cross-family Reviewer at **`low` thinking**. Verify 100% of endpoints, permissions, DB constraints, and state transitions, and spot-check roughly 30% of routine `path:line` citations instead of opening every file.
- **Standard module.** Dispatch a cross-family Reviewer at **`medium` thinking**.
- **High-risk module (auth, permissions, payments, concurrency, clinical or regulated data, cross-system audits).** Dispatch a cross-family Reviewer at **`high` thinking** with 100% verification of critical paths and sensitive-data flows.

### Cross-family review rule

Whenever the harness exposes more than one model family, assign the Reviewer from a different family than the Writer (for example DeepSeek, Gemini, or Sonnet writes while GPT 6.1 Sol reviews, or GPT 6.1 Sol writes while Gemini Pro/Neon or Sonnet reviews). Cross-family verification catches blind spots that same-family self-review misses.

## Compact worker brief templates

Subagents start with fresh context. Keep briefs short, concrete, and scoped so workers do not load the whole repository.

### Explorer brief

```text
Role: Read-only Explorer. Do not edit files, run git write commands, or start subagents.
Repo: <abs path> | Base commit: <sha> | Budget: stay well under 200k tokens.
Exact files to read: <explicit file manifest from pre-scan; do not wander outside scope>
Task: Extract verified facts for <module/slice>: <specific topics, e.g. routes, permissions, business rules, DB constraints, errors, jobs, tests>.
Rules:
- Cite real path:line for every fact. Never guess or infer unverified behavior.
- Separate implemented behavior from comments or legacy specs.
- Note any discrepancies, race conditions, or missing tests you observe.
Output: Write compact markdown (under 150 lines, bullets and tables only) to <scratch path>, update your row in <run-state.md> if instructed, and return a 5-line receipt only.
```

### Writer brief (full module or slice)

```text
Role: Technical Writer. Edit only <target file or scratch slice path> and your row in <run-state.md>. Do not modify application code, delete legacy specs, commit, or start subagents.
Repo: <abs path> | Base commit: <sha> | Target language: <lang> | Budget: finish under 200k tokens.
Inputs: Read <run-state.md>, <skeleton path (if sharded)>, <scoped explorer brief path(s)>, <template reference path>, and <repo style guide path>. Read only these source files when verifying: <exact file manifest>.
Ownership: <full document OR exact sections and reserved RN-<MOD>-xx range>.
Rules:
- Follow the template sections and omit inapplicable ones with one sentence.
- Label certainty explicitly (implemented, verified by tests, proposed, pending confirmation). Never claim a test passed unless given actual run output.
- No references to legacy spec rule numbers. No copied full schemas.
- Every Mermaid block follows C4/syntax rules, has a title, legend if styled, and plain-text equivalent.
Output: Write the file, update your status row in <run-state.md> (max 2 lines), and return a 5-line receipt only (path, line count, RN IDs used, diagram count, open questions/blockers).
```

### Reviewer brief

```text
Role: Independent Read-Only Reviewer (<low-risk|standard|high-risk> tier). Do not edit files, commit, or start subagents.
Repo: <abs path> | Base commit: <sha> | Budget: finish under 200k tokens (under 80k for low-risk tier).
Draft to audit: <draft or slice path> (sections <range>)
Note: Local static checks (fmt, lint, links, Mermaid syntax, RN uniqueness) already passed. Focus on semantic accuracy against code.
Verification scope:
- Check 100% of endpoints, permissions, DB constraints, state transitions, and sensitive-data flows against: <exact critical file paths>.
- Routine citations: <for low-risk: spot-check ~30% of remaining path:line citations (do not open every file) | for standard/high-risk: verify cited files from <exact remaining paths>>.
- Style guide: <repo style guide path>.
Classify findings strictly:
- Blocker: false claim vs code, wrong/missing path:line, permission/endpoint mismatch, invented state/entity/rationale, unrun test claimed as passed, inaccurate sensitive-data flow, duplicate or untraced RN ID.
- Important: missing key failure flow, legacy spec number reference, unexpanded acronym, Mermaid semantic/diagram mismatch, repo style rule violation.
- Minor: phrasing nit that does not affect accuracy or compliance.
Reply format:
VERDICT: APPROVE or CHANGES
R1 [Blocker|Important|Minor] <doc line> <claim> -> <verified code path:line>. Fix: <minimal fix>
Keep response compact. Report only verified findings.
```

## Review checklist and loop budget

### Structured audit checklist

The Reviewer verifies these checks explicitly:

1. **Metadata and freshness.** Front matter includes status, real review date, base commit SHA, and accurate uncommitted-changes note.
2. **Code accuracy.** Spot-check cited `path:line` references directly in the repo; verify every rule in Section 4 maps to real enforcement or is marked unverified in code.
3. **Contract and permission parity.** Every endpoint/operation in Section 8 exists in the contract and handler code, and its authorization matches Section 3 exactly.
4. **Data and state accuracy.** Every entity and key constraint in Section 6 exists in migrations/schema; every state and transition in Section 7 exists in code.
5. **Engineering handover completeness.** Section 9 names real entry points, load-bearing invariants (transactions, locks, caches, timezones, soft-deletes), and safe-change dependencies; Section 11 covers failure behavior and config variables without exposing secrets.
6. **Sensitive data honesty.** Personal/health/credential flows match actual payloads sent to third parties; missing legal or contractual facts are marked `Pending confirmation`, never invented.
7. **Traceability and test honesty.** Every rule ID in Section 4 appears in Section 14 with a test `path:line` or explicit "No test"; test execution status states honestly whether tests ran and under what prerequisites.
8. **No legacy coupling.** Zero tables mapping old spec numbers to new rule IDs and zero references like "see rule 16 of the spec".
9. **Diagrams.** Every Mermaid block passes Tier 2 static syntax checks (and Tier 3 if run), avoids `C4Component`, has a title, legend when styled, and plain-text equivalent.
10. **Links and style.** Relative links resolve, link text is descriptive, acronyms are expanded on first use, and target repository writing rules (such as `AGENTS.md`) are respected.

### Review loop cap

- **Pre-review static gate.** Run local formatting, lint, link, Mermaid static syntax, and rule ID traceability checks first so the Reviewer spends zero tokens on mechanical errors.
- **Default budget.** 1 full sequential review pass, followed by fixes for valid Blocker and Important findings (applied directly by the Coordinator for small edits, or by one `low`-effort Writer pass for larger edits), plus at most 1 targeted re-check covering only fixed Blockers.
- **Extra round.** Allowed only if a Blocker remains open with code evidence.
- **Stop condition.** Do not run another review round for Minor nits or formatting-only edits.

## Engineering writing standards (when repo has no style guide)

When the target repository defines its own writing guide (such as `AGENTS.md`), follow that guide first. When it does not, apply these Google Developer Documentation Style Guide and SWE practices:

- **Inverted pyramid.** Put scope, summary, and contract up front; push deep details and open debt toward the end.
- **Link instead of copy.** Link contracts, schemas, migrations, and ADRs rather than pasting volatile definitions that drift.
- **Active voice and present tense.** Name the actor ("the handler rejects expired tokens", not "expired tokens are rejected").
- **One term per concept.** Pick one canonical name matching the code and reuse it consistently.
- **Tables with discipline.** Use a table when entries share 3 or more parallel attributes; introduce every table with a complete sentence; avoid single-row tables.
- **Clean headings and links.** Use sentence-case headings, a single H1, no skipped heading levels, and descriptive link text (never "click here").
- **Timeless phrasing.** Never write "new", "recently", "currently", or "soon" without anchoring to a date or commit.
- **Synthetic examples only.** Never paste real personal identifiers, credentials, emails, or production payloads into docs.
