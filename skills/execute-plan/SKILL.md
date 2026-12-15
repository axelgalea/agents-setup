---
name: execute-plan
description: "Execute an approved plan or caller task graph as isolated single-task runs using DeepSeek V4.1 Flash by default, Claude Sonnet 5.5 for rescue and review, strict write-set verification, and minimal orchestrator context."
---

# Execute plan

Drive an approved plan or caller task graph to completion one verified, isolated task at a time with minimal orchestrator context.

## Caller overrides

Use these defaults unless a caller skill overrides them:
- `commit_mode`: `per-task` (commit after each pass) or `none` (no commits; roll back from backups).
- `ledger_path`: `.agents/dev/plans/<plan-slug>.md` (or a user-tracked progress file; never create `.agent/`).
- `parallel_builders`: `1` (sequential for prompt-cache reuse) or `2` (only when write-sets, imports, and verification scopes are disjoint).
- `final_review`: `auto`, `always`, or `skip`.

Store internal rollback backups at `${TMPDIR:-/tmp}/execute-plan/<plan-slug>/backup/<T-id>/<relative-repo-path>`.

## Setup (once before Task 1)

1. **Capabilities.** Call `orchestrator_capabilities` in T3 Code, or inspect configured subagent models in OpenCode or Claude Code. Record exact provider IDs, model IDs, and effort keys; never guess them. Stop if a required model is unavailable. If no subagents exist, run the same task cards sequentially in-session.
2. **Git baseline.** Run `git rev-parse HEAD` (`<base_sha>`), `git branch --show-current`, and `git status --short`. Record existing dirty paths as `baseline_dirty` and initialize an empty `accepted_dirty` set for passed uncommitted paths.
3. **Single pre-flight ask (at most 1 turn).** Ask only if a task overlaps `baseline_dirty` (build on top, let user stash, or exclude) or if `commit_mode=per-task` runs on `main` or `master` (feature branch with `wip(T<id>)` commits, or clean commits on current branch). Otherwise start Task 1 immediately.
4. **Ledger.** Write `| ID | Role/Tier | Status | Commit | Contracts |` to `ledger_path` (add `.agents/dev/` to `.gitignore` if using the default path in a repo that keeps local plans untracked). Exclude `ledger_path` from every write-set and commit.

## Rules

1. **Orchestrator boundary.** Never build or read full source files except when resolving `CONTRADICTION`. Use `rg`, `wc -c`, `git diff --stat`, 25-line head reads, or a `scout` task. Limit direct edits to `ledger_path`, scratch files, and single-file glue fixes of 5 lines or fewer.
2. **Firewall.** Never send the master plan, future tasks, or total task counts to any worker. Send only `[STATIC PREFIX]`, `[TASK]`, and explicit upstream contracts.
3. **Fresh workers and concurrency.** Start a fresh worker for every task, retry, escalation, fix, and review. Never send follow-ups via `t3_thread_send` or poll `task_status`; dispatch async with a new `clientRequestId` and wait for completion. Limits: up to 3 parallel `scout`, 1 `review`, and 1 builder (or 2 when `parallel_builders=2` and scopes are disjoint).
4. **Git ownership.** Workers never run `git add`, `commit`, `push`, `reset`, `checkout`, or `stash`. The orchestrator never runs `git add -A` or `git stash`.

## Tiers and escalation

Resolve exact IDs from Setup Step 1:
- `scout` (`research`): DeepSeek V4.1 Flash (`low`; `high` for auth or state tracing). Read-only discovery and evidence.
- `flash` (`implementation`): DeepSeek V4.1 Flash (`high`). Default builder for 1 to 5 files of routine code, UI, wiring, tests, docs, or config.
- `flash-max` (`implementation`): DeepSeek V4.1 Flash (`max`). More than 5 files, cross-module refactors, auth, payments, migrations, concurrency, state machines, or complex types.
- `sonnet` (`implementation`): Claude Sonnet 5.5 (`medium`). Escalation rescue or explicit override.
- `review` (`research`): First available model from a different family than the builder: Claude Sonnet 5.5, then Gemini Pro or Neon, then GPT 6.1 Sol. Effort: `low` for routine CRUD, `medium` default, `high` for auth, payments, concurrency, migrations, security, or cross-system audits. Stop if none is exposed.

**Failure handling:**
- **Rate limit, quota, or 429:** Never count as a logic failure. Stop calling that provider immediately. Switch to the next listed cross-family model for `review`; stop and report the blocker for builders.
- **`CONTRADICTION`:** Inspect the conflicting file directly, update remaining ledger tasks, and re-dispatch.
- **`scout` or `review` failure or bad receipt:** Retry once with the error; if it fails again, stop and report the blocker. Never silently skip a review.
- **Builder failure:**
  - Attempt 1 fails: do not revert. Dispatch a fresh worker of the same tier with modified write-set files added to `Read first` and exact failing output in `Known pitfall to avoid`. (Skip this retry for `flash-max` escalated from `flash`.)
  - Next failure: revert edits (restore any backed-up files to their relative repo paths, run `git checkout --` on unbacked clean tracked files in `Allowed write-set`, and `rm -f` new untracked files created by the task), record a failure note of 5 lines or fewer, and escalate clean-slate along `flash`, then `flash-max` (1 try), then `sonnet` (2 tries). If `sonnet` fails twice, stop and report the failure note.

## Loop

1. **Slice.** Break the plan into atomic tasks (1 to 5 files, 1 verification command per builder). Group consecutive `flash` and `flash-max` tasks for prompt-cache reuse. Write the ledger, print `ID | Goal | Tier | Files | Check`, and start Task 1.
2. **Per-task cycle:**
   - **Backup (before attempt 1 only):** If `commit_mode=none` or any write-set path is in `baseline_dirty`, copy existing repo files in `Allowed write-set` to the task backup path. Never overwrite an existing backup on retry.
   - **Dispatch** with the task card below and receive the 5-line receipt.
   - **Zero-trust gate (builders only):** Run `git status --short` and confirm zero dirty or untracked repo paths outside `Allowed write-set`, `baseline_dirty`, `accepted_dirty`, `ledger_path`, and any active sibling builder's write-set. Inspect `git diff -- <tracked-write-set>` to confirm no unauthorized test or assertion weakening, and verify new untracked write-set files exist and are non-empty. Re-run `Verification command` yourself only if receipt line 4 lacks an exit code and result summary, or if the task modified auth, payments, crypto, migrations, or security rules.
   - **Settle:** On `FAIL`, run failure handling. On `PASS`, stage only repo paths in `Allowed write-set` and commit (`wip(T<id>): <short goal>` on a feature branch; repo convention or `git-commits` on `main`/`master`) when `commit_mode=per-task`, or add them to `accepted_dirty` when `commit_mode=none`. Update the ledger and advance.
3. **Final check and review.** Run the full repo check once unless the caller defines its own gate. Run 1 `review` task if `final_review=always`, or if `final_review=auto` and any of these hold: 4 or more files changed, 200 or more diff lines, or changes touched auth, payments, migrations, or public APIs. Pass `git diff <base_sha>..HEAD` when `commit_mode=per-task`, or `git diff <base_sha> -- <accepted_dirty>` plus new files in `accepted_dirty` when `commit_mode=none`. Use `effect-review` or `sol-loop` when applicable.
4. **Handover.** Offer to squash or keep `wip(T*)` commits on a feature branch. Report commits or modified paths, changed files, and exact verification outputs.

## Worker task card

Keep `[STATIC PREFIX]` byte-identical per role across the session for prompt-cache reuse.

```text
[STATIC PREFIX]
Role: <Builder | Scout | Read-Only Reviewer>
Repo: <absolute repo path>
Conventions: <1-3 line summary of AGENTS.md, package manager, test rules, caller static refs>
Non-negotiable rules:
1. Read listed files in parallel batches (1-2 turns max). Never browse unlisted directories or read `.agents/dev/` or plan files.
2. Builders edit only `Allowed write-set`. Scouts never edit repo files (write only to a scratch path in `Allowed write-set` if writable, else return inline). Reviewers are strictly read-only.
3. Never refactor unrelated code, implement future tasks, or weaken/skip/delete tests.
4. If instructions contradict code or types, stop and return `CONTRADICTION`.
5. Never run git add, commit, push, reset, checkout, or stash. Never spawn subagents.
6. Run only `Verification command` (if present), then stop and return this exact 5-line receipt (Reviewers append verified findings after line 5):
   1) Status: PASS | FAIL | CONTRADICTION | APPROVE | CHANGES
   2) Files changed: <paths or "None">
   3) Contracts created/changed: <exports, types, routes, RN IDs, or "None">
   4) Verification: <command (exit <code>, counts or 1-line summary) or "N/A">
   5) Notes/Blockers: <exact error, contradiction, or "None">

[TASK]
Task ID: <T1>
Orientation (context only, do not implement): <1 sentence>
Objective and acceptance criteria: <exact deliverable>
Upstream contracts: <exact exports, types, paths, RN IDs, or "None">
Read first: <exact file paths>
Allowed write-set: <exact repo or scratch file paths, or "NONE">
Do not touch: <explicit boundary or "None">
Known pitfall to avoid: <only on retry or escalation, else "None">
Verification command: <single scoped command, or "None">
```
