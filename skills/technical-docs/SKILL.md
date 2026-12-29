---
name: technical-docs
description: "Generate, migrate, update, or audit technical documentation for one module, multiple modules, or a full software system by orchestrating tasks through execute-plan."
---

# Technical documentation

Produce verified technical documentation using `execute-plan` as the sole execution engine with these overrides:
- `commit_mode`: `none` (unless the user explicitly approves committing).
- `ledger_path`: `$SCRATCH/run-state.md`, where `SCRATCH="${TMPDIR:-/tmp}/tech-docs/<repo-slug>/<scope>"`.
- `parallel_builders`: `1`.
- `final_review`: `skip` (this skill schedules its own semantic reviews below).

**File loading:** The orchestrator reads only this file and `execute-plan/SKILL.md` (never `references/templates.md` unless running without subagents). Writers read `<skill-dir>/references/templates.md` and the repo style guide via `[STATIC PREFIX]`. Reviewers read zero skill files and receive the rubric inline in `[STATIC PREFIX]`.

## Domain rules

1. **Single source of truth.** Module docs own business rules and design; system docs own transversal architecture and link to modules without duplication.
2. **Code-verified facts only.** Inspect code, schemas, config, and tests before stating behavior. Cite `path:line (symbol)`. Never invent tests, rationale, owners, or approvals.
3. **Certainty labels:** `Implemented` (verified at recorded commit), `Verified by executed tests` (command, date, scope, counts from `$SCRATCH/test-run.txt`), `Proposed` (not implemented), `Pending confirmation` (unprovable from repo). Finding a test file never proves tests passed.
4. **Approval gates.** Never edit application code for discovered bugs (record failure mode, likelihood, and fix cost instead), and never delete legacy specs, commit, or push without explicit user approval.
5. **Target language.** Write docs in the repo's detected language.
6. **Static gate (`<STATIC_GATE>`):** `node "$HOME/.agents/scripts/check-doc.mjs" <doc-path> --repo <repo-root>` (append `--shorthand prefix=base` if used), chained with repo `fmt`, `lint`, or `docs:check` if configured, plus `mmdc` only if already in `PATH` or requested. Never install packages.

## Phase 0. Discovery

1. Set `$SCRATCH` and `PROFILE="${TMPDIR:-/tmp}/tech-docs/<repo-slug>/repo-profile.md"`. Always refresh `git status --short` and `git rev-parse --short HEAD` (note uncommitted files in scope). If `$PROFILE` exists, load it and skip step 2; otherwise write a 30-line `$PROFILE`.
2. Detect target language, doc roots (`docs/modulos/`, `docs/modules/`, `docs/sistema/`, `docs/decisiones/`, progress ledger), rule prefix (`RN-<MOD>-nn` or `BR-<MOD>-nn`), compliance frameworks (only if referenced in `AGENTS.md`, existing docs, or prompt), and exact `fmt`, `lint`, `docs:check`, and test commands. If no doc root exists and the task creates more than 1 file, confirm layout once.
3. Save the exact target file list from `rg --files` or `find` to `$SCRATCH/manifest.txt` and measure total bytes with `wc -c`.
4. Run scoped module tests once if safe locally and save command, date, env, and pass/skip/fail counts to `$SCRATCH/test-run.txt` (or record the skip reason). Never run full builds unless asked.

## Task graphs

**Profile:** `Compact` only if fewer than 15 files and zero auth, payments, sensitive PII, external webhooks, or state machines; else `Full`.
**Critical domain:** `TRUE` if scope touches auth, payments, sensitive PII, concurrency, or migrations; else `FALSE`.
**Reviewer effort:** `low` for `Compact`, `medium` for non-critical `Full`, `high` when Critical domain is `TRUE` or for `System`.

### Mode 1. Single module (first matching branch)

1. **Incremental update (existing doc):** Read the first 25 lines for `<recorded-sha>` and `uncommitted-changes` (warn if `yes`). Run `git diff --name-status <recorded-sha> -- <module-paths>` and `git ls-files --others --exclude-standard -- <module-paths>`. If more than half of the manifest changed, fall through to full generation below. Otherwise run **T1** (`flash-max` if Critical domain and `diff_lines >= 100`, else `flash`) to patch affected sections and front matter with `<STATIC_GATE>`. If `diff_lines < 100`, spot-check `git diff -- <doc-path>` directly; else run **T2 (`review`)** and the Review loop.
2. **Large (more than 25 files or more than 360 KB):**
   - **T0a..T0c (1 to 3 parallel `scout`):** Partition manifest by layer or subdomain; write Evidence Packs (350 lines max each, `path:line (symbol)`), canonical entity names, and estimated rule counts to `$SCRATCH/ev-*.md`.
   - Orchestrator writes immutable `$SCRATCH/skeleton.md` from scout outputs (locked section numbers, canonical names, disjoint `RN-<MOD>-nn` ranges).
   - **T1 (`flash` to `$SCRATCH/s1.md`):** Sections 3, 8, and 4 (locks final `RN-*` IDs in `Contracts`). Verify: `test -s "$SCRATCH/s1.md" && rg -q '^## ' "$SCRATCH/s1.md"`.
   - **T2 (`flash` to `$SCRATCH/s2.md`):** Sections 5, 6, 7, and 9 (consumes T1 contracts). Verify: `test -s "$SCRATCH/s2.md" && rg -q '^## ' "$SCRATCH/s2.md"`.
   - **T3 (`flash` to `$SCRATCH/s3.md`):** Sections 10 through 14 (consumes `test-run.txt` and T1 `RN-*` IDs). Verify: `test -s "$SCRATCH/s3.md" && rg -q '^## ' "$SCRATCH/s3.md"`.
   - **T4 (`flash` to `<target-doc>`):** Merge `skeleton.md` and `s1..s3.md`, write Front matter, Acronyms, Sections 1, 2, and 15 (`H*`, `S*`, `P*`, reviewed sources), and leave `s1..s3.md` intact. Verify: `<STATIC_GATE>`. Orchestrator deletes `s1..s3.md` only after T4 passes.
   - **T5 (`review`):** 1 pass if `<target-doc>` plus critical source files are 360 KB or less; else 2 sequential passes (`Pass A`: Sections 3, 4, 8, 10, 14; `Pass B`: Sections 5, 6, 7, 9, 11), then Review loop.
3. **Small (fewer than 15 files and 240 KB or less):** **T1** (`flash-max` if Critical domain else `flash`) drafts full doc with `<STATIC_GATE>`, then **T2 (`review`)** and Review loop.
4. **Medium (25 files or fewer and 360 KB or less):** If 240 KB or less, run Small with `flash-max`. If over 240 KB, run up to 3 parallel `scout` tasks into `$SCRATCH/ev-*.md` (350 lines max each), then **T2 (`flash-max`)** with `deep_read` (3 to 5 core files) and `trust_evidence` (`ev-*.md`) verified by `<STATIC_GATE>`, then **T3 (`review`)** and Review loop.

### Mode 2. Multiple modules or migration

Output an inventory table (`Module | Legacy sources | Files / KB | Priority rationale`), recommend 1 module, wait for confirmation, run Mode 1 sequentially reusing `$PROFILE` (updating repo progress ledger only on completed modules), and wait for approval before running the retirement checklist in `references/templates.md`.

### Mode 3. Full system

Locate approved `docs/modulos/*.md` (or `docs/modules/*.md`) and measure them with `wc -c` without reading them in the orchestrator. Run up to 3 parallel `scout` tasks on transversal layers, undocumented modules, and (only if module docs exceed 240 KB) a summary of existing module docs into `$SCRATCH/ev-sys-*.md`. Run **T2 (`flash-max`)** to write `arquitectura.md` (12 arc42 sections) and requested transversal docs with `<STATIC_GATE>`, then **T3 (`review` at `high`)** and Review loop.

### Mode 4. Audit only

Read the first 25 lines of the target doc for `<recorded-sha>`, run `<STATIC_GATE>` plus `git diff --name-status <recorded-sha>` and untracked check, then run 1 `review` task if `<target-doc>` plus critical files are 360 KB or less (or 2 sequential `Pass A`/`Pass B` tasks if larger). Report prioritized findings without editing files.

## Role prefix additions

**Writer and Assembler (append to `Conventions`):**
- Read in order: repo style guide and `<skill-dir>/references/templates.md`, then `$SCRATCH/skeleton.md` if present, then task files in parallel batches (1 to 2 turns max).
- Follow assigned profile; omit inapplicable sections in one sentence. Use exact certainty labels and `path:line (symbol)`. Zero legacy rule numbers, zero full DDL dumps, no `C4Component` Mermaid diagrams.
- Receipt line 3 (`Contracts`): `RN-*` IDs used, canonical entity names, line count, diagram count.

**Reviewer rubric (embed in `[STATIC PREFIX]`):**
- Static checks already passed; audit semantic accuracy against code only. Verify 100% of critical files; spot-check 30% of remaining files for `Compact`, or 100% of cited files for `Full` and `System`.
- Check: (1) front matter vs reality, (2) citations and Sec 4 rules vs code, (3) Sec 8 endpoints vs code and Sec 3 permissions 1:1, (4) Sec 6 entities/constraints and Sec 7 states vs code/migrations, (5) Sec 9 entry points/invariants/deps and Sec 11 failure modes/config without secrets, (6) sensitive external payloads vs code and unprovable claims labeled `Pending confirmation`, (7) Sec 14 vs `test-run.txt` and Sec 4 rule test links or `"No test"`, (8) zero legacy rule refs, (9) Mermaid semantics and legend/text equivalent, (10) repo style and expanded acronyms.
- Severity: `Blocker` (false claim, wrong `path:line (symbol)`, Sec 3/8 mismatch, invented state/entity/rationale, unrun test claimed passed, wrong sensitive payload, broken `RN-*` link); `Important` (missing critical failure flow, legacy ref, unexpanded acronym, diagram mismatch, style violation); `Minor` (phrasing nit).
- Verdict: `APPROVE` if zero `Blocker` and zero `Important`; else `CHANGES`. Format after receipt: `R<n> [Blocker|Important|Minor] <Sec/RN ~line> <claim> | actual: <path:line (symbol)> | fix: <minimal fix>`.

## Review loop and handover

**Review loop (max 1 fix + 1 re-check):** Stop on `APPROVE` or `Minor`-only findings. Otherwise dispatch 1 fix task (`flash-max` if Critical domain and 2 or more `Blocker` findings, else `flash`) with only the target doc, cited files, and `R1..Rn` applied bottom-up, verified by `<STATIC_GATE>`. If any `Blocker` was fixed, run 1 targeted `review` re-check on `git diff -- <target-doc>` and those `Blocker` findings, then stop and surface any remaining blocker.

**Handover:** Report clickable doc paths, exact static checks run, exact test status from `$SCRATCH/test-run.txt`, discovered code defects (failure mode, likelihood, fix cost), ADR candidates, open decisions, and approval requests before retiring legacy specs or committing.
