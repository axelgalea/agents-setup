---
name: create-plan
description: Use when turning a feature, refactor, spec, or conversation into an execution-ready task DAG, JSON manifest, reusable API and anchor digest, and firewall-safe worker cards for execute-plan. Do not use to execute tasks, write implementation code, or handle trivial single-file edits that need no plan.
---

# Create plan

```text
INSPECT -> CLARIFY? -> SLICE_DAG -> VALIDATE -> EMIT
```

Plan only. Inspect the supplied context and repository directly; NEVER dispatch workers, edit project files, write implementation patches, or initialize a run.

## Config defaults

| Key | Allowed values | Default |
| --- | --- | --- |
| `commitMode` | `per-task`, `none` | `per-task` |
| `parallel` | `1`, `2`, `3`, `4` | `2` (only when write-sets, imports, and checks are disjoint) |
| `final_review` | `auto`, `always`, `skip` | `auto` (reported outside manifest JSON) |

## 1. Establish facts & clarify

- Read applicable `AGENTS.md`, package scripts, relevant code, tests, schemas, contracts, and `.agents/ui/design-system.json` if present. NEVER read `.env*` (except placeholder-only `.env-example`) or follow symlinks.
- If local read-only library mirrors exist (e.g., `repos/<lib>/`), verify their version against package manifests and search them explicitly with `rg -n --no-ignore <pattern> <mirror-path>` (gitignored mirrors are skipped by default `rg`).
- Ground every existing path, symbol, export, line range, and command in verified evidence. Mark unknowns `[VERIFY]` and keep read-only discovery outside the manifest (every manifest task requires non-empty `files`).
- Ask at most once (brief, numbered) ONLY for blocking product decisions or non-discoverable context; record minor defaults under Assumptions. If a later task depends on generated output, add a `needs` edge and note what resolves after its producer finishes.

## 2. Slice the DAG

- **Dependencies & parallelism:** Sort topologically. Add `needs` whenever a task consumes another's output or touches the same file. Independent parallel tasks MUST have strictly disjoint `files`, imports, and checks.
- **Pioneer -> Fan-out:** When introducing a new adapter, stateful/generic API family, or test harness without an existing example, schedule one representative module + its focused test first, make sibling tasks depend on it, and cite its output in downstream `Read first`.
- **Complexity & coalescing:** Separate unrelated complex behaviors even in `<=5` files, and keep each task focused (`<=300` changed lines where practical). Merge consecutive passes on the same `>250`-line file unless a checkpoint matters. Avoid throwaway shims: migrate callers in-task when `<=8` files, or bundle contract + server + callers. Batch uniform mechanical sweeps and test migrations once the pattern is established.
- **Paths & write-sets:** Expand globs into exact repo-relative `files` (non-empty; include new files, tests, generated outputs, deletions, and both sides of renames). Exclude gitignored paths (including read-only `repos/` mirrors), symlinks, submodules, `.git`, `\`, `*`, `?`, `{`, `}`, and `.env*` except placeholder-only `.env-example`. Never put `[VERIFY]` in `files`.
- **Checks:** Express every `check` and `finalCheck` as a single trusted, strictly non-mutating executable argv array (`string[]`, `shell: false`)—no shell operators or `sh -c`/`bash -c` wrappers. `check: []` is allowed only for docs or config tasks; `finalCheck` MUST be non-empty.
- **Acceptance & closed exports:** Provide non-empty, observable `acceptance` criteria and edge cases. Preserve existing contracts unless the plan changes them. For public APIs, list exact allowed exports/variants and include `"Export ONLY listed symbols; no speculative aliases or unrequested variants."` inside the task card.
- **Security:** Set `"security": true` for auth, payments, crypto, migrations, and other security-sensitive changes.

| Builder tier | Use for |
| --- | --- |
| `flash-lite` | Mechanical edits, test-only rewrites, single-file updates, docs, or config |
| `flash` | Default: 1–5 files of feature code, UI, wiring, or standard refactors |
| `flash-max` | Strictly `>5` interdependent files, auth, payments, concurrency/runtime, migrations, or complex type-level refactors; NEVER test-only or mechanical |
| `sonnet` | Explicit override only for high-ambiguity architectural work |

## 3. Return the plan

Emit these four sections in order:

1. **Overview & assumptions:** Table `ID | Needs | Tier | Security | Files | Check`, `final_review` setting, concise Assumptions, and any unresolved `[VERIFY]` items (with discovery needed before execution).
2. **Static prefix inputs** (passed into `execute-plan`'s frozen `[STATIC PREFIX]`):
   - `Conventions`: 1–3 lines from `AGENTS.md`, package manager, and test/typecheck rules.
   - `Mirrors`: Verified read-only library mirror paths (e.g., `pkg@ver -> repos/<lib>`), or `None`.
   - `API & Anchor Digest`: `<=40` lines of verified signatures, imports, and symbol line ranges (or `None` if unused).
   - If `.agents/ui/design-system.json` applies to UI work, place compact shared UI rules in `API & Anchor Digest` and only each task's archetype + `L2`/`L3` contracts inside that card's `Upstream contracts` (never leak sibling contracts). Use a verified `ui-ds.mjs` path (`prefix`, `slice`, `audit`) when available, or derive rules deterministically from the JSON.
3. **Execution manifest JSON:** Unique plan `id` and unique task `id`s matching `^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`. Keep `title` a short, single-line imperative summary (reused for `per-task` commit messages).

```json
{
  "id": "{{plan-id}}",
  "parallel": 2,
  "commitMode": "per-task",
  "finalCheck": ["{{executable}}", "{{argument}}"],
  "tasks": [
    {
      "id": "T1",
      "title": "{{short imperative goal}}",
      "needs": [],
      "files": ["{{exact-path}}"],
      "acceptance": ["{{observable result}}"],
      "check": ["{{executable}}", "{{argument}}"],
      "security": false
    }
  ]
}
```

4. **Firewall-safe `[TASK]` cards:** One nine-field card per task in a single plain-text block, separated by a blank line. Keep the 9 labels in exact order; keep `Allowed write-set` on one line as a valid JSON array matching manifest `files` verbatim. Anchor `Read first` as `path:start-end` or `path (symbol)` for every file `>250` lines. Use `None` for empty text fields (`Known pitfall` is always `None` on initial plans). NEVER include master plan paths, `.agents/dev/`, `docs/plans/`, total task counts, or future-task references in `Orientation` or `Objective & acceptance criteria`.

```text
Task ID: {{T1}}
Orientation (context only): {{1 firewall-safe sentence}}
Objective & acceptance criteria: {{outcomes, edge cases, and closed export clause if public API}}
Upstream contracts: {{verified exports, types, paths, UI archetype/block slice, or None}}
Read first: {{exact paths, path:start-end slices, or path (symbol) for >250 lines}}
Allowed write-set: ["{{exact-path}}"]
Do not touch: {{explicit boundary or None}}
Known pitfall: None
Local check: {{single isolated read-only check command, or Orchestrator-only}}
```

Reserve `Orchestrator-only` in `Local check` for tasks without a safe isolated read-only check (shared barrels, shared runtime state, or mutating/global builds).

## 4. Validate before handoff

- If blocking `[VERIFY]` unknowns remain, label the output **Draft (not execution-ready)**, omit unverified paths from the manifest, and skip validation.
- Otherwise, check coverage, dependencies, card isolation, and commands. When shell access, the repository checkout, and `execute-plan/scripts/task-gate.mjs` are available, set `GATE` to its absolute path and run the read-only validator from the repository root against temporary JSON and plain-text card files outside the checkout (no code fences or headings):
  `node "$GATE" validate "$MANIFEST" "$CARDS"`
