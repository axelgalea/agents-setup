---
name: create-plan
description: "Generate an execution-ready, isolated-task plan using read-only DeepSeek V4.1 Flash scouts, cross-family plan review, strict write-sets, and minimal orchestrator context. Use when turning a feature, refactor, or multi-file change into an approved task graph for execute-plan. Do not use to execute tasks, edit repo source files, or handle trivial single-file changes that need no plan."
---

# Create plan

Turn a request into an approved, execution-ready plan at `.agents/dev/plans/<plan-slug>.md` with verified file paths, disjoint write-sets, explicit contracts, and minimal orchestrator context.

## Overrides

Use these defaults unless a caller overrides them:
- `plan_path`: `.agents/dev/plans/<plan-slug>.md` (never create `.agent/`).
- `plan_review`: `auto`, `always`, or `skip`.
- `max_scouts`: `3` parallel read-only scouts.
- `target_parallel_builders`: `1` (default) or `2` (emit disjoint wave tags when safe).

Store scout scratch notes at `${TMPDIR:-/tmp}/create-plan/<plan-slug>/scout-<S-id>.md`.

## Setup (once before scouting)

1. **Capabilities.** Call `orchestrator_capabilities` in T3 Code, or inspect configured subagent models in OpenCode or Claude Code. Record exact provider IDs, model IDs, and effort keys; never guess them. If no subagents exist, run the same read-only discovery sequentially in-session.
2. **Repo baseline.** Run `git branch --show-current` and `git status --short`. Record dirty paths as `baseline_dirty`. Read top-level conventions (`AGENTS.md`, manifest/test scripts) using `rg` or 25-line head reads only.
3. **Path collision check.** If `plan_path` already exists, ask before overwriting or pick a new `<plan-slug>`.

## Rules

1. **Read-only on source.** Never edit repo source files, tests, configs, or git history. Write only to `plan_path` and scratch notes (plus `.gitignore` if adding `.agents/dev/` for untracked local plans).
2. **Orchestrator boundary.** Never read full source files except when resolving `CONTRADICTION` between scouts or between user intent and code. Use `rg`, `wc -c`, 25-line head reads, or `scout` tasks.
3. **Fresh workers and concurrency.** Start a fresh worker for every scout, retry, and plan review. Never send follow-ups via `t3_thread_send` or poll `task_status`; dispatch async with a new `clientRequestId` and wait for completion. Limits: up to `max_scouts` parallel `scout` workers and `1` `review` worker.
4. **Firewall hygiene.** Never put total task counts, plan file paths, or references to future tasks inside any task's `Orientation` or `Objective and acceptance criteria`.
5. **Hard stop before execution.** Stop after presenting the plan and wait for explicit user approval. Never begin executing tasks.

## Tiers and failure handling

Resolve exact IDs from Setup Step 1:
- `scout` (`research`): DeepSeek V4.1 Flash (`low`; `high` for auth, migrations, complex types, or state tracing). Read-only codebase mapping and verification-command discovery.
- `review` (`research`): First available model from a different family than `scout`: Claude Sonnet 5.5, then Gemini Pro or Neon, then GPT 6.1 Sol. Effort: `low` for 1 to 3 routine tasks, `medium` default, `high` for auth, payments, migrations, concurrency, security, or cross-system architecture. Stop if none is exposed.

**Failure handling:**
- **Rate limit, quota, or 429:** Never count as a logic failure. Stop calling that provider immediately. Switch to the next listed cross-family model for `review`; stop and report the blocker for `scout` (offer in-session fallback).
- **`CONTRADICTION`:** Inspect only the conflicting file/lines directly. Resolve from code if unambiguous; otherwise surface it in the single clarification turn.
- **Scout or review failure or bad receipt:** Retry once with the exact error; if it fails again, stop and report the blocker. Never silently skip a required review.
- **Plan review returns `CHANGES`:** Revise the affected tasks once and re-check modified sections. If blocking issues remain, report them to the user rather than looping.

## Workflow

1. **Scope and scout.** Split unknown codebase areas into 1 to 3 disjoint `scout` tasks (architecture/paths, contracts/types/exports, test and verification commands). Dispatch in parallel using the scout task card below.
2. **Single clarification gate (at most 1 turn).** Ask only for non-discoverable constraints that scouting could not resolve (ambiguous product behavior, breaking API choices, out-of-scope boundaries, or `plan_path` overwrite). Skip if the request and code evidence are already unambiguous; record minor defaults under `Assumptions`.
3. **Synthesize task graph.** Slice the work into atomic tasks aligned 1-to-1 with `execute-plan`:
   - **Size:** 1 to 5 files and 1 exact scoped verification command per builder task.
   - **Tier tagging:**
     - `flash`: 1 to 5 files of routine code, UI, wiring, tests, docs, or config.
     - `flash-max`: More than 5 files (only when unsplittable), cross-module refactors, auth, payments, migrations, concurrency, state machines, or complex types.
     - `sonnet`: Explicit override only for high-ambiguity architectural cores (use sparingly).
     - `scout`: Mid-plan discovery task only when a later task depends on generated schemas or runtime output from an earlier task.
   - **Ordering and batching:** Order topologically; group consecutive `flash` and `flash-max` tasks for prompt-cache reuse. Mark `Parallel group: wave-<N>` only when write-sets, imports, shared fixtures, and verification scopes are strictly disjoint; otherwise mark `sequential`.
   - **Grounding:** Every path in `Read first`, every existing path in `Allowed write-set`, and every `Verification command` must come from verified scout evidence or baseline checks. Never guess paths or test flags.
   - **Contract lineage:** Every entry in a task's `Upstream contracts` must match either verified existing code or an earlier task's `Contracts produced`.
4. **Write plan.** Save `.agents/dev/plans/<plan-slug>.md` using the output template below. Add `.agents/dev/` to `.gitignore` if the repo keeps local plans untracked.
5. **Cross-family plan review.** Run 1 `review` task if `plan_review=always`, or if `plan_review=auto` and any hold: 4 or more tasks, `target_parallel_builders=2`, or tasks touch auth, payments, migrations, concurrency, or public APIs. Audit:
   - Grounded paths, symbols, and scoped verification commands.
   - Acyclic dependencies, disjoint write-sets per parallel wave, and proper tiering.
   - Continuous `Contracts produced` to `Upstream contracts` lineage.
   - Zero firewall leaks (no task counts, plan paths, or future-task references in task cards).
   - Overlaps with `baseline_dirty` flagged clearly.
6. **Handover.** Print `ID | Goal | Tier | Deps | Files | Check`, recommended `execute-plan` overrides, open assumptions or `baseline_dirty` overlaps, and the `plan_path`. Ask the user to approve, edit, or execute the plan.

## Scout and reviewer task card

Keep `[STATIC PREFIX]` byte-identical per role across the session.

```text
[STATIC PREFIX]
Role: <Scout Plan Read-Only Reviewer |>
Repo: <absolute repo path>
Conventions: <1-3 line summary of AGENTS.md, package manager, test rules>
Non-negotiable rules:
1. Read listed files in parallel batches (1-2 turns max). Scouts explore only scoped targets; Reviewers read only the plan and listed evidence files.
2. Strictly read-only on repo files. Scouts may write concise evidence (40 lines max) to the scratch path in `Allowed write-set`, else return inline. Reviewers never write files.
3. Never run git add, commit, push, reset, checkout, or stash. Never spawn subagents.
4. If instructions contradict code or types, stop and return `CONTRADICTION`.
5. Stop and return this exact 5-line receipt (append concise evidence or verified findings after line 5):
   1) Status: PASS | FAIL | CONTRADICTION | APPROVE | CHANGES
   2) Files changed: <scratch path or "None">
   3) Contracts found/checked: <exact exports, types, routes, test scripts, or "None">
   4) Verification: <inspected command/check or "N/A">
   5) Notes/Blockers: <exact conflict, missing path, or "None">

[TASK]
Task ID: <S1 R1 |>
Orientation: <1 sentence>
Objective and acceptance criteria: <exact questions to answer or audit checklist>
Read first: <exact file paths or search roots>
Allowed write-set: <scratch path for Scout, or "NONE">
Do not touch: All repo files
Known pitfall to avoid: <only on retry, else "None">
Verification command: None
```

## Plan output template

Write `.agents/dev/plans/<plan-slug>.md` in this exact shape so `execute-plan` can run it without re-slicing:

```markdown
# Plan: <Title>

## Execution metadata
- `commit_mode`: <per-task | none>
- `ledger_path`: `.agents/dev/plans/<plan-slug>.md`
- `parallel_builders`: <1 | 2>
- `final_review`: <auto | always | skip>
- `full_repo_check`: `<exact verified command>`
- `baseline_dirty_overlaps`: <paths or "None">

## Static prefix conventions
<1-3 line summary of AGENTS.md, package manager, test rules, static refs — copied verbatim into execute-plan [STATIC PREFIX]>

## Assumptions and out of scope
- <verified constraint or explicit non-goal>

## Ledger

| ID | Role/Tier | Status | Commit | Contracts |
|----|-----------|--------|--------|-----------|
| T1 | flash | PENDING | - | - |

## Tasks

### T1: <Short goal>
- **Tier:** `flash`
- **Depends on:** None
- **Parallel group:** sequential
- **Contracts produced:** `<exact exports, types, routes, RN IDs, or "None">`

```text
Task ID: T1
Orientation (context only, do not implement): <1 firewall-safe sentence>
Objective and acceptance criteria: <exact deliverable and edge cases>
Upstream contracts: None
Read first: <exact verified repo paths>
Allowed write-set: <exact repo paths to edit or create>
Do not touch: <explicit boundary>
Known pitfall to avoid: None
Verification command: <single exact scoped command>
```
