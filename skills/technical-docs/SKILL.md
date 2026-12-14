---
name: technical-docs
description: "Generate, migrate, update, or audit technical documentation for a single module, multiple modules, or a full software system"
---

# Technical documentation

Produce accurate, self-contained technical documentation that an engineering team can use on day one to understand how a module or system works, why it behaves that way, and how to change it safely.

## Non-negotiable rules

- **Single source of truth.** Module docs own business rules and verified technical design. System docs own transversal architecture and link to modules, never duplicating across layers.
- **Verify against real code.** Inspect contracts, domain, backend, frontend, migrations, seeds, jobs, config, and tests before stating behavior. Cite real `path:line (symbol)`. Never invent tests, rationale, owners, or approvals.
- **Label certainty explicitly:**
  - `Implemented` (verified in code at recorded commit).
  - `Verified by executed tests` (exact command, date, scope, pass/skip/fail counts).
  - `Proposed` (agreed or suggested, not yet implemented).
  - `Pending confirmation` (cannot be proven from repo: prod config, legal contracts, unrecorded intent).
  Finding a test file never proves tests passed.
- **No unsolicited code fixes.** Record bugs, race conditions, or discrepancies with failure mode, likelihood, and fix cost; wait for user approval before editing code.
- **Explicit approval gates.** Never delete or retire legacy specs, commit, or push without explicit user approval.
- **Git hygiene.** Record `git status` and base commit honestly, respect unrelated changes, never run `git stash`, and keep all scratch files outside the repo in `${TMPDIR:-/tmp}/tech-docs/<repo-slug>/<scope>/`.
- **Target language.** Write generated docs in the repository's target language (detected in Phase 0), even though these instructions are in English.

## File loading by role (do not over-load)

- **Coordinator (you):** Read only this file (`SKILL.md`). Do not read `references/templates.md` unless running in single-agent fallback or assembling the final shell.
- **Writer:** Read `references/templates.md` (and repo style guide) as its static prefix.
- **Reviewer:** Reads zero skill files; its static rubric lives inline in the Reviewer brief below.

## Phase 0. Discovery (run once per repo/module)

1. **Reuse or create repo profile.** Set `SCRATCH="${TMPDIR:-/tmp}/tech-docs/<repo-slug>/<scope>"`. If `${TMPDIR:-/tmp}/tech-docs/<repo-slug>/repo-profile.md` exists (Mode 2 multi-module), load it and skip steps 2 to 4; only refresh git state. Otherwise save a 30-line `repo-profile.md` covering steps 2 to 4.
2. **Git state.** Run `git status --short` and `git rev-parse --short HEAD`. Note whether uncommitted changes touch the target scope.
3. **Conventions and language.** Detect target language (`AGENTS.md`, existing docs, or prompt), doc roots (`docs/modulos/`, `docs/modules/`, `docs/sistema/`, `docs/decisiones/`, progress ledger), approved pilot docs for rule prefixes (`RN-<MOD>-nn` / `BR-<MOD>-nn`), and compliance frameworks (for example ISO/IEC 25010 or data-protection skills, applied only when relevant). If no doc directory exists, propose a layout and confirm before creating multiple files.
4. **Boundaries and tooling.** Map packages and layers and discover exact `fmt`, `lint`, `docs:check`, and test commands. Never install dependencies.
5. **Deterministic file manifest.** Use local shell search (`rg`, file listings) to build the exact file list for the target scope so workers never wander the repo.
6. **Single test run.** If module tests can run locally without destructive side effects, run them **once** now and save exact command, date, environment, and pass/skip/fail counts to `$SCRATCH/test-run.txt`. If skipped or blocked, record why in `test-run.txt`. Never run full builds unless asked.

## Modes of operation

### Mode 1. Single module (create, migrate, or update)

- **Incremental update (existing doc):** Run `git diff --name-status <recorded-sha> -- <module-paths>` AND `git ls-files --others --exclude-standard -- <module-paths>` (captures working-tree and untracked changes, not just `..HEAD`). Warn if prior front matter had `uncommitted-changes: yes`. Patch only affected sections plus front matter. If total diff is **<100 lines**, skip the separate Reviewer: run static gate and verify patched lines directly against `git diff`.
- **Small (<15 source files):** Skip Explorers. Dispatch 1 Writer directly (`Compact` profile if low-risk/simple CRUD, else `Full`), run static gate, run 1 Reviewer, apply fixes via Resume-First.
- **Medium (15 to 25 source files):** If total source fits comfortably under ~70k tokens, use 1 Writer directly. Otherwise run up to 3 parallel read-only Explorers writing structured Evidence Packs, then 1 Writer with explicit `deep_read` (3 to 5 core logic files) vs `trust_evidence` (mechanical files the Writer does not re-open unless contradicted), static gate, 1 Reviewer, Resume-First fixes.
- **Large (25+ source files or >90k tokens in one pass):**
  1. Run deterministic pre-scan plus lightweight Explorers (up to 3 parallel) only if needed to map subdomains.
  2. Coordinator locks `$SCRATCH/skeleton.md` (immutable headings, canonical names, disjoint `RN-<MOD>-nn` ranges) and `$SCRATCH/run-state.md`.
  3. Dispatch sequential **Affinity Slices** (1 Writer at a time, Explore-and-Draft directly against slice code to avoid double-reading):
     - **Slice 1 (`Sec 3 + Sec 8 + Sec 4`):** Permissions, contracts, and business rules (shares routes, guards, and domain; prevents S3/S8 drift and locks final `RN-*` IDs).
     - **Slice 2 (`Sec 5 + Sec 6 + Sec 7 + Sec 9`):** Flows, data model, lifecycles, and internals (shares services, repos, migrations, and UI).
     - **Slice 3 (`Sec 10..14`):** Security/quality, ops/config, decisions, debt, and traceability (consumes `test-run.txt` and Slice 1 `RN-*` IDs).
     - **Assembly (`Front matter + Acronyms + Sec 1 + Sec 2 + Sec 15`):** Coordinator merges slices, fills executive shell (`H*`/`S*`/`P*`/reviewed sources), and deletes temp slice files.
  4. Run static gate (`check-doc.mjs` plus repo `fmt`/`lint`), then sequential Reviewer (1 pass if <110k tokens, else sequential domain passes), then Resume-First fixes plus targeted re-check.

### Mode 2. Multiple modules / migration

1. Present a concise inventory table (Module, legacy sources, size, priority rationale: sensitive data, auth, integrations, shared ownership) and recommend one next module. Wait for scope confirmation.
2. Execute Mode 1 per module, closing one completely before starting the next unless a batch is approved.
3. Start a fresh Coordinator session (or compact) between modules, reusing `repo-profile.md`. Update the repo's progress ledger only on completed milestones.
4. Wait for explicit user approval before running the retirement checklist in `references/templates.md`.

### Mode 3. Full system

1. **Module-docs-first:** Read existing approved `docs/modulos/*.md` as primary Level 2 input; do not re-explore already documented module internals. Run up to 3 parallel Explorers strictly on transversal layers (entry points, global auth, infra/deploy, shared packages) and undocumented modules.
2. Draft or update `arquitectura.md` (12 arc42 sections) and only the transversal docs requested in scope using `references/templates.md`.
3. Run static gate and sequential Reviewer (risk-tiered).

### Mode 4. Audit only

1. Run static gate (`check-doc.mjs`) on target doc(s) and `git diff --name-status <recorded-sha>` plus untracked check on module paths.
2. Dispatch 1 Reviewer pass (risk-tiered) against the doc and code.
3. Present a prioritized drift and defect report (`Blocker` / `Important` / `Minor` plus `check-doc` output) without editing any file until the user asks to apply fixes.

## Orchestration, caching, and context discipline

### Harness discovery and fallback

- Inspect harness capabilities before delegating (`orchestrator_capabilities` in T3 Code; native subagents in Claude Code, Codex, OpenCode, Antigravity). Never invent model IDs or pass unsupported thinking options.
- **No subagents available:** Execute the exact same phases sequentially using `$SCRATCH/` files (explore notes, then draft or slices, then static gate, then explicit Reviewer pass spot-checking disk).

### Concurrency, budgets, and single-writer state

- **Parallelism:** Up to **3 parallel read-only Explorers** only. All writing, fixing, and reviewing run **strictly sequentially (1 at a time)**.
- **Token budget:** Target **40k to 90k tokens** per worker (soft cap 110k, hard cap 160k, absolute ceiling 200k). Keeping workers under 110k preserves citation accuracy and leaves room for session resume. Workers write to disk and return a **5-line receipt only**.
- **Single-writer ledger:** **Only the Coordinator writes `$SCRATCH/run-state.md`** (capped <120 lines, updated in place). Subagents never edit `run-state.md`, which eliminates parallel write races and read-only permission errors. If a read-only Explorer lacks write tools, it returns its Evidence Pack in its reply and the Coordinator saves it to `$SCRATCH/`.

### Prompt caching (maximize KV cache hits)

1. **Static-First Prefix Stacking:** In every worker brief, place immutable content first and volatile per-task state last:
   - Order: `[1] Fixed role and rules`, then `[2] Static repo AGENTS.md + references/templates.md`, then `[3] Immutable skeleton.md`, then `[4] Volatile tail (run-state.md, test-run.txt, slice manifest, task)`.
2. **Intra-role model affinity:** Use the **same model and provider** across all Writer slices of a module so Slice 2 and Slice 3 hit Slice 1's warm cache. Rotate providers only **between roles** (Writer family A to Reviewer family B) or on quota/429 errors.
3. **Parallel batch reads:** Instruct every worker to read manifest files in parallel batches (1 to 2 turns max), never one file per turn.
4. **TTL-friendly cadence:** Run tests once in Phase 0, dispatch slices back-to-back without heavy stalls between them, and run fast static checks before calling the Reviewer.

### Resume-First lifecycle (never discard warm context)

- **Fixes (Writer to Fixer):** If the harness supports session resume or reply and the Writer ended under ~120k tokens, **resume the original Writer** with findings `R1..Rn` (applied bottom-up by section or RN anchor). Otherwise launch a fresh `low`-effort Writer reading only the affected sections and cited files.
- **Re-check (Reviewer R1 to R2):** **Resume the same Reviewer session** passing only `git diff` of the doc fixes (and code diff if any). Open a fresh Reviewer thread only after a major rewrite or when the harness lacks resume.
- **Loop cap:** 1 full review pass, then fix valid `Blocker` and `Important` findings, then at most 1 targeted re-check on fixed `Blocker`s. Never loop on `Minor` nits.

### Zero-token static gate (always run before Reviewer)

Run before invoking any Reviewer:
1. `node <skill-dir>/scripts/check-doc.mjs <doc-path> --repo <repo-root>` (add `--shorthand prefix=base` if the doc uses path shorthands). Fix mechanical errors before spending Reviewer tokens.
2. Repo `fmt` / `lint` / `docs:check` if configured (plus `mmdc` only if already in `PATH` or explicitly requested; never install packages).

### Role, model, and risk-tier matrix

| Role | Thinking effort | Preferred harness models (pick exposed IDs) |
| --- | --- | --- |
| **Coordinator** | `medium` (`low` tiny diffs; `high` full-system arc42 or cross-module conflicts) | Main model (Sonnet, GPT 6.1 Sol, Gemini Pro/Neon; Hydrogen `medium` for <15 files / incremental) |
| **Explorer** (max 3 parallel; skip <15 files) | `low` (`minimal` inventories; `high` on OpenCode-Go DeepSeek v4.1 Flash 1214 for auth/state tracing) | OpenCode-Go DeepSeek v4.1 Flash 1214 (`low` default; `high` for complex logic), Hydrogen, Gemini Flash/Flash-Lite, Haiku, Luna |
| **Writer** (1 sequential; keep same model across slices) | OpenCode-Go DeepSeek v4.1 Flash 1214: `high` (`low` trivial edits). Hydrogen/Sonnet/Sol: `low` (`medium` complex rules/arc42) | OpenCode-Go DeepSeek v4.1 Flash 1214 (`high` default), Hydrogen, Sonnet 5.5, GPT 6.1 Sol (`low`) |
| **Reviewer** (1 sequential; **cross-family** vs Writer) | Skip `<100` diff. `low` CRUD (100% critical + ~30% spot-check). `medium` standard. `high` auth/payments/concurrency/regulated/cross-system | Different family from Writer: GPT 6.1 Sol, Gemini Pro/Neon, Sonnet 5.5, or Hydrogen (`low` CRUD) |

- **Quota fallback:** On rate limit, quota, or capacity failure, immediately stop calling that provider and switch to another in the same tier. Never silently skip a review pass.

### Compact handoff ledger (`$SCRATCH/run-state.md`, Coordinator-only write)

```markdown
# Run state: <scope>
Commit: <sha> | Uncommitted: <yes/no> | Lang: <lang> | Profile: <Compact|Full|System>
Target: <output path> | Tests: <$SCRATCH/test-run.txt summary>

## Queue (sequential, 40k-90k tokens/worker)
| ID | Slice / Sections | RN range | Status | Notes (max 2 lines) |
| --- | --- | --- | --- | --- |
| S1 | Sec 3, 8, 4 | RN-MOD-01..40 | done | 210 lines; RN-MOD-01..22 used |
| S2 | Sec 5, 6, 7, 9 | none | next | Uses entity names from S1 |

## Open questions / defects
- <item with path:line (symbol)>
```

## Static-First worker briefs

Keep the top block identical across workers of the same role to preserve prompt cache. Put all dynamic paths and tasks at the bottom.

### Explorer brief

```text
[STATIC PREFIX]
Role: Read-only Explorer. Do not modify repo files, run git writes, or spawn subagents.
Rules:
- Read manifest files in parallel batches (1-2 turns max), never one file per turn.
- Extract verified raw facts into compact markdown tables/bullets (200-350 lines max): routes/permissions, DB constraints, typed errors, env/config keys, state transitions, tests, and observed bugs/discrepancies.
- Cite exact `path:line (symbol)` for every fact. Separate implemented code from comments/legacy specs.
- Never edit run-state.md. If you can write to the scratch path below, save the Evidence Pack there and return a 5-line receipt; otherwise return the Evidence Pack directly in your reply.

[TASK]
Repo: <abs path> | Commit: <sha> | Budget: <60k tokens
Scratch output: <$SCRATCH/explore-area.md>
Exact files to read (do not wander): <manifest>
Focus areas: <specific topics>
```

### Writer brief

```text
[STATIC PREFIX]
Role: Technical Writer. Edit only the assigned target/slice path. Never modify application code, delete legacy specs, edit run-state.md, commit, or spawn subagents.
Reading order (strictly for cache reuse; read code files in parallel batches of 1-2 turns max):
1. Repo style guide (if present) and `<skill-dir>/references/templates.md`.
2. Immutable skeleton (if sharded).
3. Volatile context & source files listed under [TASK].
Rules:
- Follow the assigned profile and template sections; omit inapplicable sections in one sentence.
- Label certainty explicitly (`Implemented`, `Verified by executed tests`, `Proposed`, `Pending confirmation`). Never claim tests passed without `test-run.txt` output.
- Cite `path:line (symbol)`. Zero legacy spec rule numbers. Zero copied full schemas/DDL.
- Mermaid diagrams must follow `references/templates.md` syntax and C4 rules.
- Return a 5-line receipt only: output path, line count, RN IDs used, diagram count, open questions/defects.

[STATIC REFS]
Style guide: <repo AGENTS.md or none>
Templates: <skill-dir>/references/templates.md
Skeleton: <$SCRATCH/skeleton.md or none>

[TASK]
Repo: <abs path> | Commit: <sha> | Lang: <lang> | Profile: <Compact|Full|System> | Budget: 40k-90k tokens (cap 110k)
Write to: <target or slice path>
Ownership: <full doc OR exact sections + reserved RN-<MOD>-xx range>
Volatile context: <$SCRATCH/run-state.md>, <$SCRATCH/test-run.txt>, <evidence packs or none>
Deep-read source files: <exact core files to open>
Trust-evidence files (do not re-open unless contradicted): <mechanical files covered by evidence pack, or none>
```

### Reviewer brief (static rubric inline, no extra skill files needed)

```text
[STATIC PREFIX]
Role: Independent Read-Only Reviewer. Do not edit files, commit, or spawn subagents.
Note: Local static checks (`check-doc.mjs`, fmt, lint) already passed. Spend tokens only on semantic accuracy against code. Read files in parallel batches (1-2 turns max).
Audit checklist:
1. Front matter metadata (status, date, SHA, uncommitted changes) matches reality.
2. Cited `path:line (symbol)` and Section 4 rules match real enforcement (or marked unverified).
3. Section 8 contracts/endpoints exist in code and match Section 3 permissions exactly.
4. Section 6 entities/constraints match migrations/schemas; Section 7 states/transitions match code.
5. Section 9 names real entry points, load-bearing invariants, and safe-change dependencies; Section 11 covers failure behavior and config without secrets.
6. Sensitive-data third-party payloads match code; unverified legal/ops facts marked `Pending confirmation`.
7. Section 14 matches real test output (`test-run.txt`); every S4 rule has test `path:line` or explicit "No test".
8. Zero legacy spec rule mappings or references ("see rule N").
9. Mermaid diagrams semantically match code (no `C4Component`, real names, legend/text equivalent).
10. Repo writing rules respected and acronyms expanded on first use.
Severity:
- Blocker: false claim vs code, wrong path/line/symbol, S3/S8 mismatch, invented state/entity/rationale, unrun test claimed passed, wrong sensitive-data flow, broken RN traceability.
- Important: missing critical failure flow, legacy spec ref, unexpanded acronym, diagram semantic mismatch, repo style violation.
- Minor: phrasing nit not affecting accuracy.
Reply format (compact, verified findings only):
VERDICT: APPROVE | CHANGES
R1 [Blocker|Important|Minor] <Section/RN-ID ~line> <claim> -> <verified path:line (symbol)>. Fix: <minimal fix>

[TASK]
Tier: <low-risk|standard|high-risk> | Repo: <abs path> | Commit: <sha> | Budget: <60k low / <110k std-high
Style guide: <repo AGENTS.md or none> | Test log: <$SCRATCH/test-run.txt>
Draft to audit: <draft path> (sections <range>)
Critical files (verify 100% of endpoints, permissions, DB constraints, states, sensitive flows): <paths>
Remaining files (<low-risk: spot-check ~30% | standard/high: verify cited files>): <paths>
```

## Handover to user

Close with a compact summary:
- Clickable path to the generated or updated doc(s) and Mermaid validation tier executed (for example Tier 2 static vs Tier 3 `mmdc`).
- Exact test execution status (command plus pass/fail/skip, or explicitly why tests were not run).
- Any code defects discovered (failure mode, likelihood, fix cost) and proposed ADR candidates (waiting for selection).
- Open user decisions and an explicit approval request before retiring legacy specs or committing.
