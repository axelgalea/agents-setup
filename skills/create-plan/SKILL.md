---
name: create-plan
description: "Turn a feature, refactor, spec, or conversation into a task DAG, JSON manifest, API digest, and firewall-safe worker cards in .agents/dev/plans/. Use when planning multi-step implementation work (e.g., \"create a plan\", \"let's plan\", \"plan this feature\"). Do not use to execute tasks, write code, or handle trivial single-file edits."
---
# Create plan

```text
INSPECT -> CLARIFY? -> SLICE_DAG -> VALIDATE -> SAVE_AND_EMIT
```

## Config & paths

| Key | Allowed values | Default |
| --- | --- | --- |
| `planPath` | `.agents/dev/plans/{{YYYY-MM-DD}}_{{plan-id}}.md` | Required save path for validated plans |
| `commitMode` | `per-task`, `none` | `per-task` |
| `parallel` | `1`, `2`, `3`, `4` | `2` (only when `files`, imports, and checks are disjoint) |
| `final_review` | `auto`, `always`, `skip` | `auto` (reported outside manifest JSON) |

## Hard invariants

- **Plan-only write boundary:** NEVER dispatch workers, edit project source files, write implementation patches, or initialize an execution run. The ONLY file this skill may create or overwrite is `planPath` (creating `.agents/dev/plans/` if absent), and ONLY after validation passes.
- **Evidence & secrets:** Ground every existing path, symbol, export, line range, and command in verified repo evidence; mark unknowns `[VERIFY]` and keep read-only discovery outside the manifest. NEVER read `.env*` (except placeholder-only `.env.schema` and `.env-example`) or follow symlinks.
- **Write-set hygiene:** Every manifest task MUST have non-empty, exact repo-relative `files` (expanded globs; include new files, tests, generated outputs, deletions, and both sides of renames). Exclude gitignored paths (including read-only `repos/` mirrors), symlinks, submodules, `.git`, `\`, `*`, `?`, `{`, `}`, `.env*` (except `.env.schema` and `.env-example`), and `[VERIFY]`.
- **Check safety:** Express every `check` and `finalCheck` as a single trusted, strictly non-mutating executable argv array (`string[]`, `shell: false`)—no shell operators or `sh -c`/`bash -c` wrappers. `check: []` is allowed only for docs or config; `finalCheck` MUST be non-empty.
- **Closed exports:** Preserve existing contracts unless the plan changes them. For public APIs, list exact allowed exports/variants and include `"Export ONLY listed symbols; no speculative aliases or unrequested variants."` inside the task card.
- **Card firewall:** NEVER mention master plan paths, `.agents/dev/`, `docs/plans/`, total task counts, or future-task references in `[TASK]` card `Orientation` or `Objective & acceptance criteria`.

## Builder tiers (harness-agnostic)

Emit ONLY the semantic tier (`low`, `medium`, `high`, `frontier`) in plans; model columns are informative defaults overridden per execution harness.

| Tier | Use for | Google | Anthropic | OpenAI | OpenCode |
| --- | --- | --- | --- | --- | --- |
| `low` | Mechanical edits, test-only rewrites, single-file updates, docs, or config | Helium | Haiku | Luna | DeepSeek 4.1 Flash |
| `medium` | Default: 1–5 files of feature code, UI, wiring, or standard refactors | Helium | Sonnet | GPT 6.1 Sol | DeepSeek 4.1 Flash |
| `high` | Strictly `>5` interdependent files, auth, payments, concurrency/runtime, migrations, or complex type-level refactors (NEVER test-only or mechanical) | Neon | Sonnet (high thinking) | Sol High | DeepSeek 4.1 Flash |
| `frontier` | Explicit override only for high-ambiguity architectural work | Neon | Opus | Astra 6.3 | DeepSeek 4.1 Flash |

## Protocol

1. **Inspect & clarify:**
   - Read applicable `AGENTS.md`, package scripts, relevant code, tests, schemas and contracts. For UI work, read the product's `DESIGN.md` if present, usually `.agents/ui/DESIGN.md`. Check the active theme, shared controls and a representative view against it.
   - For local read-only library mirrors (e.g., `repos/{{lib}}/`), verify their version against package manifests and search explicitly with `rg -n --no-ignore {{pattern}} {{mirror-path}}` (default `rg` skips gitignored mirrors).
   - Ask at most one brief, numbered clarification round ONLY for blocking product decisions or non-discoverable context; log minor defaults under `Assumptions`.
2. **Slice the DAG:**
   - **Topology & parallelism:** Sort topologically. Add `needs` whenever a task consumes another's output (including generated artifacts; note what resolves after the producer finishes) or touches the same file. Independent parallel tasks MUST have strictly disjoint `files`, imports, and checks.
   - **Shared UI:** Reuse a verified example when one exists. For a new visual direction across screens, schedule the theme and shared controls needed for one representative view first. Include a rendered comparison with the reference in that view's acceptance criteria. Because automated `check` commands cannot verify visual fidelity, stop the plan after that pioneer view for visual sign-off before planning fan-out screens when a new visual direction is unproven, or explicitly note in `Assumptions` that dependent screens will run without a human visual gate. Name proposed shared APIs in the producing task and cite its files in downstream `Read first`. Keep a guide-only request free of implementation tasks.
   - **Pioneer -> Fan-out:** When introducing a new adapter, stateful/generic API family, or test harness without an existing example, schedule one representative module + focused test first, make siblings depend on it, and cite its output in downstream `Read first`.
   - **Scope & coalescing:** Separate unrelated complex behaviors even in `<=5` files; target `<=300` changed lines where practical. Merge consecutive passes on the same `>250`-line file unless a checkpoint matters. Avoid throwaway shims (migrate callers in-task when `<=8` files, or bundle contract + server + callers). Batch uniform mechanical sweeps and test migrations once the pattern is established.
   - **Acceptance & security:** Write non-empty, observable `acceptance` criteria and edge cases per task. Set `"security": true` for auth, payments, crypto, migrations, and other security-sensitive changes.
3. **Validate & handle fallbacks:**

| Condition | Action |
| --- | --- |
| Blocking `[VERIFY]` unknowns remain | Label output **Draft (not execution-ready)**, omit unverified paths from manifest, skip validator, and emit in chat only (do NOT write `planPath`). |
| Shell + repo checkout + sibling `execute-plan/scripts/task-gate.mjs` available | Write manifest JSON and plain-text cards (no fences/headings) to temp files outside the checkout and run from repo root: `node "$GATE" validate "$MANIFEST" "$CARDS"` (resolving `GATE` to the sibling `../execute-plan/scripts/task-gate.mjs` next to this skill directory). On non-zero exit, fix defects and re-run before saving. |
| No shell or `task-gate.mjs` absent | Manually verify DAG acyclicity, disjoint parallel write-sets, card/manifest `files` parity, card firewall, and non-mutating checks. |
| Read-only host (filesystem write unavailable) | Emit the validated plan in chat and state the target `planPath`. |

4. **Save & emit:** Write the validated plan to `.agents/dev/plans/{{YYYY-MM-DD}}_{{plan-id}}.md` (current ISO date + exact manifest `id`) and emit the same four sections in order.

## Output contract

1. **Overview & assumptions:** Table `ID | Needs | Tier | Security | Files | Check`, `final_review` setting, concise `Assumptions`, and any unresolved `[VERIFY]` items (with discovery needed before execution).
2. **Static prefix inputs** (for the execution harness's frozen `[STATIC PREFIX]`):
   - `Conventions`: 1–3 lines from `AGENTS.md`, package manager, and test/typecheck rules.
   - `Mirrors`: Verified read-only library mirror paths (`{{pkg}}@{{ver}} -> repos/{{lib}}`), or `None`.
   - `API & Anchor Digest`: `<=40` lines of verified signatures, imports, and symbol line ranges (plus concise shared visual anchors for UI work), or `None`.
3. **Execution manifest JSON:** Unique `id` and task `id`s matching `^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`. Single-line imperative `title` (reused for `per-task` commit messages).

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

4. **Firewall-safe `[TASK]` cards:** One nine-field card per task in a single plain-text block separated by a blank line. Keep the 9 labels in exact order; keep `Allowed write-set` on one line as a valid JSON array matching manifest `files` verbatim. Anchor `Read first` as `{{path}}:{{start}}-{{end}}` or `{{path}} ({{symbol}})` for every file `>250` lines. Use `None` for empty text fields (`Known pitfall` is always `None` on initial plans). Reserve `Orchestrator-only` in `Local check` for tasks without a safe isolated read-only check (shared barrels, shared runtime state, or mutating/global builds).
   - For UI cards, put the product's `DESIGN.md` (with line ranges if `>250` lines), the verified theme path, and any saved reference image paths from the guide's sources table into `Read first`. In `Upstream contracts`, identify what to borrow from each source and what stays unchanged, and cite relevant guide sections, examples and component exports where available. Give observable checks such as matching title alignment at the reference width. If workers lack a saved reference image, include the relevant observations and mark what still needs visual review.

```text
Task ID: {{T1}}
Orientation (context only): {{1 firewall-safe sentence}}
Objective & acceptance criteria: {{outcomes, edge cases, and closed export clause if public API}}
Upstream contracts: {{verified exports, types, paths, relevant UI decisions, or None}}
Read first: {{exact paths, path:start-end slices, or path (symbol) for >250 lines}}
Allowed write-set: ["{{exact-path}}"]
Do not touch: {{explicit boundary or None}}
Known pitfall: None
Local check: {{single isolated read-only check command, or Orchestrator-only}}
```
