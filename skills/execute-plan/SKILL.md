---
name: execute-plan
description: Use when executing or resuming an approved multi-task plan in one Git checkout with scoped workers, verification and optional per-task commits. Do not use to author a plan, explore a codebase or handle a standalone edit.
---

# Execute plan

Use one run per non-sparse checkout with Git and Node 20+. Set `GATE` and `CTX` to the absolute paths of this skill's [task-gate.mjs](scripts/task-gate.mjs) and [ctx.mjs](scripts/ctx.mjs). Run commands from the project root. Set `RUN` to the manifest ID. The gate stores state under `git rev-parse --git-path execute-plan/$RUN`.

Leave unrelated edits and ignore rules alone. Never use `git add -A`, `git stash` or `git reset`. Never follow symlinks or access `.env*` except placeholder-only `.env-example`. Use targeted reads for missing contracts, warnings and sensitive changes.

## Prepare or resume

For an existing run, use `node "$GATE" status "$RUN"`. Recover active work before starting another wave. Load [escalation.md](references/escalation.md) on interruption, failure, rate limiting, pause or restore. Never reinitialize a run.

Resolve the available workers before dispatch. Use fresh workers for each attempt, with no follow-up turns or polling. If workers are unavailable, select one ready ID per wave and execute its card in session. Read only the authorized inputs. Report unavailable required tiers or independent review.

| Role or tier | Preferred model and effort |
| --- | --- |
| Read-only scout | DeepSeek V4.1 Flash low, high for auth or state tracing. At most 3 scouts outside the gate. |
| `flash-lite`, `flash`, `flash-max` | DeepSeek V4.1 Flash medium, high and max respectively |
| `sonnet` | Claude Sonnet 5.5 medium for rescue or explicit override |
| Reviewer | Choose a different family than the builder. Prefer Claude Sonnet 5.5, then Gemini Pro/Neon, then GPT 6.1 Sol. Use low for CRUD, medium by default and high for sensitive work. |

For a new run, keep `MANIFEST` and `CARDS` outside the checkout. Use the approved JSON and plain nine-line cards, without Markdown fences or headings. If cards are missing, derive them from the approved scope using [worker-card.md](references/worker-card.md). For older plans, recover tier and domain from the overview or default to `flash` and `global`. Resolve unknowns before dispatch. Check that consumers depend on producers and new patterns start with one tested example. Preserve approved scope and acceptance criteria.

1. Verify every command against project instructions. Use non-mutating argument arrays. Only docs and config tasks may skip a task check. Require a full `finalCheck`. Flag security-sensitive tasks with `security: true`.
2. Run `node "$CTX" validate-plan "$MANIFEST" "$CARDS"`. It checks the graph, paths, argument format, card structure, IDs and write-sets. Review command trust, acceptance coverage and disclosure of future work yourself.
3. Run `node "$GATE" init "$MANIFEST"`. Default to `parallel: 2` (1 to 4) and `commitMode: "per-task"`. Ask once about unresolved choices. On main/master use an approved feature branch or explicit `--allow-main`. For overlapping edits, get approval to exclude them or use `commitMode: "none"` with `--allow-dirty`. Revalidate changed inputs.
4. Show `ID | Needs | Tier | Domain | Files | Check`. Load the worker card template once before dispatch.

## Prepare worker context

If `docs/ai/map.md` exists, run `node "$CTX" check-map`. Resolve stale references before relying on them. Use verified project evidence if the map is absent. Only run `node "$CTX" init-map` when asked to create a starter map, outside an active run.

Freeze one prefix per role and domain using global conventions, the matching domain block, verified mirrors and the absolute `CTX` path. Send each worker only that prefix and its card. Keep the plan, task counts and future tasks private.

With a local TypeScript compiler API, use `node "$CTX" exports --max-lines 60 <files...>` for declaration summaries and `node "$CTX" anchors <file> <symbols...>` for top-level ranges. Resolve `[RESOLVE_RANGE]` and refresh moved ranges before dispatch. Verify inferred types and truncated declarations in source. Without the API, use targeted searches and project checks. Reserve scouts for remaining questions.

## Run each wave

1. Run `node "$GATE" begin "$RUN"` for ready tasks. Pass explicit ready IDs to serialize shared imports, runtime or tooling. The gate checks path conflicts only.
2. Dispatch disjoint builders asynchronously. Wait for all writers to stop. Resolve `FAIL` and `CONTRADICTION` through the recovery guide. Treat successful receipts as pending verification.
3. Build `RECEIPTS` from reported files, e.g. `{"T1":["src/a.ts"],"T2":[]}`. Run `node "$GATE" verify "$RUN" "$RECEIPTS"`. It compares paths and runs task checks sequentially. A retry must account for all edits since the wave began. Never substitute observed paths for worker reports.
4. For each warning or security task inspect `node "$GATE" diff "$RUN" TASK_ID`. Resolve unsafe logic or weakened tests before proceeding. Reverify after edits.
5. Run `node "$GATE" settle "$RUN"`. Repeat while ready tasks remain. Resolve paused or blocked work before final verification.

## Finish

Run `node "$GATE" final "$RUN"`. Require one read-only review for `final_review: always` or when `auto` (default) and either `reviewMetrics.autoReviewTriggered` is true or a public API changed. Honor `skip`. Stop if required review is unavailable.

Send the reviewer `node "$GATE" diff "$RUN"` output, criteria, contracts and results. On `CHANGES`, prepare scoped fix cards and a JSON task array. Verify commands and validate the combined plan and cards before extending. Run `node "$GATE" extend "$RUN" "$FIXES"`, repeat the waves and final check, then request fresh review until `APPROVE`.

Confirm status shows all tasks done, no active, waiting, ready or paused IDs, and a non-null `final`. Report commits, paths, acceptance gaps, checks and review outcome. Offer to squash or keep feature branch commits. Do not push.
