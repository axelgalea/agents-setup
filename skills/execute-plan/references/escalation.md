# Escalation & recovery

All commands run from repo root with `node "$GATE"`. Never delete unknown edits or reset baseline just to pass.

## Failure transition table

Max **3 total builder attempts** per task (`verify` / gate failure = builder failure).

| Trigger / Start tier | Fail # | Restore | Next action | Budget |
| --- | --- | --- | --- | --- |
| `429` / rate limit | any | No | Stop calling provider; `review` falls back to next cross-family; builder pauses or stops and reports blocker | Excluded |
| `CONTRADICTION` / missing file | any | No | Orchestrator reads conflicting range. If scope unchanged, patch card and re-dispatch. If new path needed, `restore` + `pause` or finish wave then `extend` | Counts (`<=3`) |
| `scout` / `review` error | 1 -> 2 | N/A | 1 retry with error; 2nd failure -> STOP and report (never skip required review) | Max 2 |
| `flash-lite` / `flash` | 1 | No | Keep edits; 1 fresh same-tier retry (`Read first` += changed paths/ranges, `Known pitfall` = exact stderr) | `2/3` |
| `flash-lite` / `flash` | 2 | **Yes** | Log `<=5`-line note -> clean-slate `sonnet` (final attempt) | `3/3` |
| `flash-max` (localized compile/test typo) | 1 | No | 1 in-place `flash-max` retry with exact stderr | `2/3` |
| `flash-max` (type/design impasse) | 1 | **Yes** | Log `<=5`-line note -> clean-slate `sonnet` (1 `sonnet` retry allowed within `3/3`) | `2/3 -> 3/3` |
| `flash-max` | 2 | **Yes** | Log `<=5`-line note -> clean-slate `sonnet` (final attempt) | `3/3` |
| `sonnet` (initial) | 1 -> 2 | No | 1 fresh `sonnet` retry; 2nd failure -> STOP and report | Max 2 |
| `restore` fails | any | N/A | **STOP immediately** before dispatching another worker | Fatal |

## Gate recovery procedures

- **Clean rollback (`restore`):**
  1. Run `node "$GATE" audit "$RUN"` (captures current `token`) and `node "$GATE" diff "$RUN" TASK_ID` to confirm exact edits being discarded.
  2. Run `node "$GATE" restore "$RUN" TASK_ID TOKEN`. Restores dirty pre-wave files from snapshot, restores clean tracked files from `HEAD`, and deletes newly created files for `TASK_ID`.
- **Partial wave failure (`pause` / `resume`):** If `T1` is blocked while `T2` succeeded in the same wave, `restore` `T1` so it has zero residual edits, run `node "$GATE" pause "$RUN" T1`, then `verify` and `settle` `T2`. Unblock later between waves via `node "$GATE" resume "$RUN" T1`.
- **Scope expansion (`extend`):** Run only between waves (no active wave) with a non-empty JSON task array: `node "$GATE" extend "$RUN" "$FIXES"`. New target files must not have pre-existing local changes outside the run.
- **`RECEIPT_MISMATCH`:** Inspect `node "$GATE" diff "$RUN" TASK_ID`. Never copy `actual` paths blindly into `verify`; resolve mistaken cross-file edits or re-dispatch the affected task.
- **`OUT_OF_SCOPE` / `DRIFT` / `CHECK_MUTATED_REPO`:** Stop all writers and preserve the checkout. Identify the cause (unassigned edit, background formatter, mutating test, Git hook) and reconcile before continuing.
- **Interrupted session / stale lock:** Run `node "$GATE" status "$RUN"` and `node "$GATE" audit "$RUN"` to resume cleanly. If `LOCKED` appears, confirm the reported PID is not running before removing the lock file.
