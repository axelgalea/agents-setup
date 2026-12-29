---
name: execute-plan
description: "Execute an approved multi-task implementation plan or refactor DAG in a single Git checkout with wave-parallelized fresh workers, cached API digests, zero-trust cryptographic write-set gates, and cross-family final review. Use when executing a multi-task plan end-to-end or resuming an incomplete run. Do not use to author plans from scratch, run exploratory audits without tasks, or perform isolated single-file edits."
---

# Execute plan

```text
SETUP -> COALESCE -> VALIDATE -> INIT -> WAVE_LOOP* -> FINAL -> REVIEW? -> HANDOVER
```

## Config & paths

| Key | Values | Default |
| --- | --- | --- |
| `commitMode` | `per-task`, `none` | `per-task` |
| `parallel` | `1`, `2`, `3`, `4` | `2` |
| `final_review` | `auto`, `always`, `skip` | `auto` |

- Resolve `GATE` to [scripts/task-gate.mjs](scripts/task-gate.mjs) beside this `SKILL.md` (`{{SKILL_DIR}}/scripts/task-gate.mjs`). Never resolve it inside the target repo's `scripts/`. Run all `node "$GATE"` commands from the repo root (Node 20+, Git, non-sparse checkout, one run per checkout).
- Run state, snapshots, and lock live privately under `git rev-parse --git-path execute-plan/RUN_ID` (never tracked, never edit project `.gitignore`).
- Load [references/worker-card.md](references/worker-card.md) once before wave 1. Load [references/escalation.md](references/escalation.md) on demand for retries, `CONTRADICTION`, `429`, `OUT_OF_SCOPE`, `pause`, or `restore`.

## Hard invariants

- **Orchestrator boundary:** NEVER read full source files except to resolve `CONTRADICTION` or inspect a `WARN` / `security: true` diff. Keep the orchestrator thin: do not dump clean wave diffs into context.
- **Firewall:** NEVER send workers the master plan, future tasks, or total task counts. Send ONLY `[STATIC PREFIX]`, `[TASK]`, and explicit upstream contracts.
- **Fresh async workers:** Start a fresh worker per task, retry, escalation, and review. Dispatch asynchronously; NEVER send follow-up turns or poll status. Caps: `<=3 scout`, `1 review`, `<=parallel` disjoint builders. Wait until all writers finish before running `verify` or `settle`.
- **Git & check authority:** Workers NEVER run Git write commands (`add`/`commit`/`push`/`reset`/`checkout`/`stash`). Orchestrator NEVER runs `git add -A`, `git stash`, or `git reset`. Builders may run a single isolated read-only check (`Local check`) to self-heal compile/test typos unless marked `Orchestrator-only`; `verify` ALWAYS re-runs authoritative checks sequentially (`shell: false`) after writers stop.
- **Environment & symlink privacy:** NEVER read, search, diff, back up, or target `.env*` files except exact `.env.schema` and `.env-example` containing placeholders. NEVER follow symlinks. Leave project ignore rules and outside dirty files untouched.

## Tiers

Map abstract tiers to discovered subagents in `SETUP` (`[UNVERIFIED: harness-specific discovery]`). If no subagents exist, execute cards sequentially in-session with identical boundaries and gate calls.

| Tier | Mode | Model & effort | Scope |
| --- | --- | --- | --- |
| `scout` | Read-only | DeepSeek V4.1 Flash (`low`; `high` auth/state tracing) | Upfront `<=40`-line API/anchor digest or targeted discovery |
| `flash-lite` | Build | DeepSeek V4.1 Flash (`medium`) | Mechanical edits, test-only rewrites, single-file updates, docs, config |
| `flash` | Build | DeepSeek V4.1 Flash (`high`) | Default: 1–5 files of feature code, UI, wiring, standard refactors |
| `flash-max` | Build | DeepSeek V4.1 Flash (`max`) | Strictly `>5` interdependent files, auth, payments, concurrency/runtime, migrations, complex type-level refactors; NEVER test-only/mechanical |
| `sonnet` | Build | Claude Sonnet 5.5 (`medium`) | Escalation rescue or explicit override |
| `review` | Read-only | 1st cross-family vs. builder: `Claude Sonnet 5.5` -> `Gemini Pro/Neon` -> `GPT 6.1 Sol` | Effort: `low` CRUD, `medium` default, `high` auth/payments/concurrency/migrations/security; STOP if unavailable when required |

## Coalesce & manifest rules (before `init`)

- Separate unrelated complex stateful/generic APIs (schedule a pioneer + test first when no example exists); merge consecutive passes on the same `>250`-line file unless a behavioral checkpoint requires separation, preserving all acceptance criteria.
- Avoid throwaway shims: migrate callers in-task when `<=8` files, or bundle contract + server + callers. Batch uniform mechanical sweeps and test migrations into one `flash-lite` or `flash` task.
- Expand globs once into exact repo-relative `files` (include new files, deletions, both sides of renames, tests, generated outputs). Declare `needs` whenever a task consumes another's output or touches the same file.
- Verify every `check` and `finalCheck` argv array against repository instructions (single trusted non-mutating executable, `shell: false`, no `sh -c`/`bash -c` wrappers; `[]` allowed only for non-code/docs/config tasks). Mark auth/payments/crypto/migrations/security tasks with `"security": true`.
- Anchor `Read first` as `path:start-end` or `path (symbol)` for every file `>250` lines.

## Execution protocol (pseudocode, not runnable)

```text
// 1. SETUP, VALIDATE & INIT (or RESUME)
models = discoverSubagents() // stop if required tiers missing
// Existing run? Run `node "$GATE" status "$RUN"` and jump to active wave or next begin.

// Write manifest JSON (and optional plain-text cards) outside tracked repo files (e.g. $TMPDIR):
// { id, parallel, commitMode, finalCheck: string[], tasks: [{ id, title, needs, files, acceptance, check, security? }] }
// Deterministic read-only pre-flight check (0 LLM tokens, zero repo/git mutation):
valOut = json(sh(`node "$GATE" validate "$MANIFEST" "$CARDS_IF_PRESENT"`))

// Single pre-flight ask (max 1 turn; skip if already authorized):
// - If `init` reports LOCAL_CHANGES: ask (build on top with commitMode="none" + --allow-dirty | user stashes | exclude).
// - If commitMode="per-task" on main/master: ask (feature branch wip(T_ID) | clean commits on main/master with --allow-main).
initOut = sh(`node "$GATE" init "$MANIFEST"`) // pass --allow-dirty or --allow-main ONLY if authorized

if (!providedDigest && (sharedVersionedApis || anyTargetFileLines > 250)) {
  digest = runScout({ maxLines: 40 }) // exact signatures, verified imports, symbol line ranges
}
// Freeze [STATIC PREFIX] per role with Conventions, verified Mirrors (or "None"), and Digest (see references/worker-card.md).
printTable("ID | Needs | Tier | Security | Files | Check")

// 2. WAVE_LOOP
while (true) {
  wave = json(sh(`node "$GATE" begin "$RUN"`)) // pass explicit ready IDs (`begin "$RUN" T1`) to serialize shared runtime/tooling
  receipts = dispatchAsyncFreshWorkers(wave)   // use references/worker-card.md

  // READY / ALREADY_SATISFIED -> verify; FAIL / CONTRADICTION -> load references/escalation.md before verifying.
  receiptMap = Object.fromEntries(wave.map((t) => [t.id, receipts[t.id].files])) // NEVER copy gate paths to force a pass
  ver = json(sh(`node "$GATE" verify "$RUN" '${JSON.stringify(receiptMap)}'`))
  // `verify` enforces zero drift, exact receipt match, heuristic diff audit, and sequential authoritative checks.

  flaggedIds = wave
    .filter((t) => t.security || ver.warnings.some((w) => w.task === t.id))
    .map((t) => t.id)
  for (tid of flaggedIds) {
    inspectDiff(sh(`node "$GATE" diff "$RUN" "${tid}"`)) // warnings are heuristics, not proof of preserved assertions
    // If tests were weakened or logic is unsafe -> do NOT settle; follow references/escalation.md.
  }

  state = json(sh(`node "$GATE" settle "$RUN"`))
  if (state.ready.length === 0 && state.waiting.length === 0 && state.active.length === 0) break
}

// 3. FINAL & REVIEW
fin = json(sh(`node "$GATE" final "$RUN"`)) // requires all tasks done & none paused; runs finalCheck + computes reviewMetrics
needsReview =
  final_review === "always" ||
  (final_review === "auto" && (fin.reviewMetrics.autoReviewTriggered || touchedPublicApi))

if (needsReview) {
  fullDiff = sh(`node "$GATE" diff "$RUN"`) // pure unified diff, pre-filtered (no .env*, no symlinks, no binary blobs)
  // Dispatch 1 cross-family review worker (see references/worker-card.md). Required review MUST APPROVE.
  // On CHANGES: write fix tasks JSON array -> `node "$GATE" extend "$RUN" "$FIXES"` -> re-run WAVE_LOOP + FINAL + fresh review.
}
```

## Handover

- Confirm `node "$GATE" status "$RUN"` shows `active: []`, `waiting: []`, `paused: []`, all IDs in `done`, and `final` non-null.
- On feature branches with `per-task` commits, offer to squash or keep `wip(T*)` commits. Do not push.
- Report commits/paths, changed files, acceptance coverage (or explicit gaps), and exact verification outputs.
