---
name: execute-plan
description: "Execute an approved plan or caller task graph as isolated, wave-parallelized worker runs with cached API digests, targeted line-range reads, script-enforced write-set gates, and cross-family final review. Use when executing a multi-task implementation plan or refactor graph end-to-end. Do not use to author plans from scratch, perform single-file ad-hoc edits, or run exploratory codebase audits without a task list."
---

# Execute plan

## Overrides

Defaults unless the caller overrides them:

- `commit_mode`: `per-task` | `none` (default: `per-task`).
- `ledger_path`: `.agents/dev/plans/<plan-slug>.md` (never `.agent/`).
- `parallel_builders`: `2` for disjoint waves, `1` when scopes overlap (default: `2`).
- `final_review`: `auto` | `always` | `skip` (default: `auto`).

Rollback backups path: `${TMPDIR:-/tmp}/execute-plan/<plan-slug>/backup/<T-id>`.
Resolve `TASK_GATE` to the absolute path of [scripts/task-gate.sh](scripts/task-gate.sh) beside this skill. Run it from the target repository root. It does not live in the target repository's `scripts/` directory.

## Setup (once before wave 1)

1. **Capabilities.** Inspect available subagent capabilities `[UNVERIFIED: harness-specific discovery]` and record exact provider IDs, model IDs, and effort keys. Stop if required tiers are unavailable; if no subagents exist, execute cards sequentially in-session. In that fallback, the same read/write boundaries and checks apply, and the orchestrator may implement each card directly.
2. **Git baseline.** Run `git rev-parse HEAD` (`<base_sha>`), `git branch --show-current`, and `git -c core.quotePath=false status --porcelain=v1 -uall`. Record existing dirty paths as `baseline_dirty` (CSV) and initialize empty `accepted_dirty`. Use a fresh backup directory for this run. CSV sets contain repository-relative paths or Bash patterns, with no spaces added around commas. Commas and newlines in filenames are unsupported; stop if encountered. Keep baseline and accepted entries literal; escape Bash pattern characters in those entries.
3. **Single pre-flight ask (max 1 turn).** Ask ONLY if a task overlaps `baseline_dirty` (build on top, let the user stash, or exclude) or if `commit_mode=per-task` runs on `main`/`master` (feature branch with `wip(T<id>)` commits vs. clean commits on the current branch). Existing authorization answers this ask. Otherwise proceed immediately.
4. **Shared API & anchor digest (cache primer).** If tasks share version-pinned library APIs or files over 250 lines, dispatch 1 upfront `scout` (or reuse verified plan contracts) to emit a digest of at most 40 lines with exact type signatures, verified imports, and symbol line ranges. Embed it inside `[STATIC PREFIX]` and freeze that prefix byte-identical per role for the run. When earlier tasks move anchors or change signatures, pass current ranges and contracts in the later task card; those supersede cached entries.
5. **Ledger.** Write `| Wave | ID | Tier | Status | Commit | Contracts |` to `ledger_path` (ensure `.agents/dev/` is gitignored if untracked). Exclude `ledger_path` from every write-set and commit.

## Rules

1. **Orchestrator boundary.** Never read full source files except when resolving `CONTRADICTION` or inspecting a `WARN:` flagged by the gate. Limit direct edits to `ledger_path`, scratch files, and single-file glue fixes of at most 5 lines.
2. **Firewall.** Never send the master plan, future tasks, or total task counts to workers. Send ONLY `[STATIC PREFIX]`, `[TASK]`, and explicit upstream contracts.
3. **Fresh async workers.** Start a fresh worker per task, retry, escalation, and review. Dispatch asynchronously; never send follow-up turns or poll worker status. Follow the runtime's completion mechanism. Limits: up to 3 `scout`, 1 `review`, and up to `parallel_builders` disjoint builders. Settle Git operations sequentially after workers finish.
4. **Git ownership.** Workers never run `git add`, `commit`, `push`, `reset`, `checkout`, or `stash`. The orchestrator never runs `git add -A` or `git stash`. Delegate task backup, verification, commit, and rollback to `TASK_GATE`.
5. **Environment privacy.** Never access files whose basename starts with `.env`, except exactly `.env-example` containing placeholders. Exclude `.env*` from broad content searches and read `.env-example` separately. This applies to workers, backups, diffs, verification commands, and final review. Never follow symlinks to bypass this rule. The gate rejects protected paths and symlink paths before reading their contents.

## Tiers & escalation

Map abstract tiers to discovered models from setup step 1:

- `scout` (`research`): DeepSeek V4.1 Flash (`low`; `high` only for auth/state tracing). Read-only discovery.
- `flash-lite` (`implementation`): DeepSeek V4.1 Flash (`medium`). Mechanical edits, test-only rewrites, single-file updates, docs, config.
- `flash` (`implementation`): DeepSeek V4.1 Flash (`high`). Default builder for 1 to 5 files of feature code, UI, wiring, or standard refactors.
- `flash-max` (`implementation`): DeepSeek V4.1 Flash (`max`). Strictly for over 5 interdependent source files, auth, payments, concurrency/runtime, migrations, or complex type-level refactors. Never use for test-only or mechanical tasks.
- `sonnet` (`implementation`): Claude Sonnet 5.5 (`medium`). Escalation rescue or explicit override.
- `review` (`research`): First available cross-family model vs. builder (`Claude Sonnet 5.5`, then `Gemini Pro/Neon`, then `GPT 6.1 Sol`). Effort: `low` CRUD, `medium` default, `high` auth/payments/concurrency/migrations/security. Stop if unavailable when review is required.

**Failure handling (max 3 builder attempts total per task):**

- **Rate limit / 429:** Never count as logic failure. Stop calling that provider; fall back to the next cross-family model for `review`, or stop and report the blocker for builders.
- **`CONTRADICTION`:** Inspect the conflicting file range directly, patch affected ledger tasks, and re-dispatch within the attempt budget.
- **`scout` / `review` failure:** Retry once with the error; on the second failure stop and report. Never silently skip required review.
- **Builder started on `flash-lite` or `flash`:**
  - Fail 1: Keep edits. Dispatch 1 fresh same-tier retry, adding modified paths/ranges to `Read first` and exact stderr to `Known pitfall`.
  - Fail 2: Roll back, log a note of at most 5 lines, and escalate clean-slate to `sonnet` for the third and final attempt.
- **Builder started on `flash-max`:**
  - Fail 1 (localized compile/test typo): 1 in-place `flash-max` retry with exact stderr.
  - Fail 1 (type-system/design impasse) or fail 2: Roll back, log a note of at most 5 lines, and escalate clean-slate to `sonnet`. Allow one rescue retry only if it fits within 3 total attempts.
- **Builder started on `sonnet`:** Allow one fresh retry, then stop on a second failure.
- A gate failure is a builder failure. If rollback fails, stop before dispatching another worker.

## Execution loop

### 1. Coalesce & wave-slice

Before wave 1, normalize the task graph to eliminate churn:

- **Merge same-file passes.** Combine consecutive tasks modifying the same file over 250 lines unless a distinct behavioral checkpoint requires separation.
- **No throwaway shims.** Never create temporary deprecated adapters just to delete them in the next task. Migrate callers in the same task when at most 8 files, or bundle contract, server, and callers.
- **Batch mechanical sweeps.** Group uniform test migrations or single-pattern codemods into one `flash-lite` or `flash` task.
- **Scoped verification only.** Every task's `Verification command` runs ONLY affected test files and the affected workspace typecheck. Reserve full-repo verification for the final check.
- **Assign waves.** Pack tasks with disjoint write-sets, non-conflicting imports, and independent verification scopes into parallel waves, up to `parallel_builders`.
- **Anchor `Read first`.** For files over 250 lines, specify `path:start-end` or `path (symbol)` instead of bare paths.

Write the ledger, print `Wave | ID | Goal | Tier | Files | Check`, and start wave 1.

### 2. Per-wave cycle

For each task in the current wave, in parallel up to `parallel_builders`:

1. **Backup (attempt 1 only).** If `commit_mode=none` or any write-set path overlaps `baseline_dirty`, run:

   ```sh
   "$TASK_GATE" backup "<backup_dir>" <expanded_write_set_paths...>
   ```

   Pass concrete paths, including existing untracked files and explicit missing/deleted paths. Do not pass globs to `backup`. Never overwrite a task backup on retry. The snapshot preserves file contents, absent paths, and the staged patch. Use another backup directory for a new run.

2. **Dispatch** the worker card below and receive the 5-line receipt.
3. **Zero-trust gate (builders only).** Run:

   ```sh
   "$TASK_GATE" verify \
     --allowed "<allowed_csv>" \
     --baseline "<baseline_csv>" \
     --accepted "<accepted_csv>" \
     --exclude "<ledger_path>,<sibling_allowed_csv>"
   ```

   Inspect `git diff -- <path>` ONLY if stdout contains `WARN:` or the task touches auth/payments/crypto/migrations/security. Include new files in that inspection. Gate warnings are heuristics; they do not prove assertions retain their behavior. Re-run `Verification command` yourself ONLY if receipt line 4 omits exit code + summary, or on security-critical paths.

4. **Settle.**
   - On `FAIL`, follow failure handling. Roll back through:

     ```sh
     "$TASK_GATE" rollback --backup "<backup_dir>" --allowed "<allowed_csv>"
     ```

   - On `PASS` and `commit_mode=per-task`, run:

     ```sh
     "$TASK_GATE" commit --message "<msg>" --allowed "<allowed_csv>"
     ```

     Use `wip(T<id>): <short goal>` on feature branches; follow repo convention on `main`/`master`. The commit excludes unrelated staged files. With `commit_mode=none`, append touched paths to `accepted_dirty`.
   - Update the ledger and advance. A failed gate does not authorize deletion or reversion outside the task's write-set.

### 3. Final check & review

Run the full-repo verification command once. Run 1 `review` worker if `final_review=always`, or if `final_review=auto` and any apply: at least 4 files changed, at least 200 diff lines, or changes touched auth, payments, migrations, or public APIs.

Pass `git diff <base_sha>..HEAD -- <task_paths>` (`per-task`) or `git diff <base_sha> -- <accepted_dirty>` + new files (`none`). Enumerate safe paths first, exclude protected environment files, and never dump an unfiltered repository diff. A required review must approve before handover; route findings through bounded fix tasks and a fresh review.

### 4. Handover

Offer to squash or keep `wip(T*)` commits on feature branches. Report commits/paths, changed files, and exact verification outputs.

## Worker task card

Keep `[STATIC PREFIX]` byte-identical per role across the session.

```text
[STATIC PREFIX]
Role: <Builder | Read-Only Reviewer | Scout>
Repo: <absolute repo path>
Conventions: <1-3 line summary of AGENTS.md, package manager, test rules>
API & Anchor Digest:
<frozen verified signatures, imports, and symbol ranges, at most 40 lines; "None" if unused>
Rules:
1. Read ONLY listed files/ranges in 1 parallel batch. Never dump whole files over 300 lines; use rg -n + targeted slices. Never inspect node_modules/**/*.d.ts for APIs already in the digest. Never browse .agents/dev/ or plan files. Current task contracts and ranges supersede cached entries.
2. Builders edit ONLY Allowed write-set. Scouts edit nothing (scratch path only if listed). Reviewers are strictly read-only.
3. No unrelated refactors, future-task work, or test weakening/skipping. Never access .env* files except exactly .env-example with placeholders. Exclude .env* from broad searches; do not bypass via symlinks, scripts, Git, or verification commands.
4. On code/type contradiction, stop immediately and return CONTRADICTION.
5. Never run git write commands (add/commit/push/reset/checkout/stash) or spawn subagents.
6. Edit cleanly, run Verification command once (fix directly from stderr without re-reading unchanged files), then output ONLY this 5-line receipt (reviewers append findings after line 5). If a fix changes code after verification, rerun the affected check and report its actual result:
   1) Status: PASS | FAIL | CONTRADICTION | APPROVE | CHANGES
   2) Files changed: <paths or "None">
   3) Contracts created/changed: <exports, types, routes, or "None">
   4) Verification: <command (exit <code>, counts or 1-line summary) or "N/A">
   5) Notes/Blockers: <exact error, contradiction, or "None">

[TASK]
Task ID: <T1>
Orientation (context only): <1 sentence>
Objective & acceptance criteria: <exact deliverable>
Upstream contracts: <exact exports, types, paths, or "None">
Read first: <exact paths or path:start-end slices>
Allowed write-set: <exact repo/glob paths or "NONE">
Do not touch: <explicit boundary or "None">
Known pitfall: <retry/escalation stderr only, else "None">
Verification command: <single scoped command, or "None">
```
