---
name: create-plan
description: Generate an execution-ready task DAG, JSON manifest, and firewall-safe worker cards directly from attached code, specs, or conversation context for execute-plan without subagent scouts. Use when turning a feature, refactor, or multi-file change into an approved plan and manifest for execute-plan. Do not use to execute tasks, write full implementation code, or handle trivial single-file edits that need no plan.
---

# Create plan

```text
INSPECT -> CLARIFY? -> SLICE_DAG -> SELF_AUDIT -> EMIT
```

## Defaults & execution config

| Key | Allowed values | Default |
| --- | --- | --- |
| `commitMode` | `per-task` \| `none` | `per-task` |
| `parallel` | `1` \| `2` \| `3` \| `4` | `2` (only when write-sets, imports, and checks are disjoint) |
| `final_review` | `auto` \| `always` \| `skip` | `auto` |

## Hard invariants

- **Plan only, no implementation:** NEVER write full feature code or patches. Emit only the overview, JSON manifest, static prefix context, and `[TASK]` cards.
- **Ground every reference:** Every existing path in `files` or `Read first`, every symbol in `Upstream contracts`, and every `check` / `finalCheck` argv array MUST come from attached files, pasted context, or conversation evidence. Never invent paths, exports, or flags; tag unconfirmed items `[VERIFY]` or prepend a `T0` `scout` task.
- **Exact, safe paths only:** Expand all globs into exact repo-relative file paths (include new files, deletions, both sides of renames, tests, and generated outputs). NEVER include `.env*` (except exact `.env-example`), symlinks, `.git`, or gitignored paths.
- **Trusted argv checks:** Express every `check` and `finalCheck` as an executable argv array (`string[]`, `shell: false`, no shell operators). `check: []` is allowed only for non-code/docs/config tasks.
- **Firewall hygiene:** NEVER include total task counts, plan file paths, `.agents/dev/` paths, or references to future tasks inside any card's `Orientation` or `Objective & acceptance criteria`.
- **Single clarification cap:** Ask clarifying questions at most once before generating the plan.

## Tier assignment

| Tier | Scope |
| --- | --- |
| `scout` | `T0` discovery when repo context is missing, or mid-plan discovery when a later task depends on generated schema/runtime output |
| `flash-lite` | Mechanical edits, test-only rewrites, single-file updates, docs, config |
| `flash` | Default for 1-5 files of feature code, UI, wiring, or standard refactors |
| `flash-max` | Strictly >5 interdependent files (when unsplittable), auth, payments, migrations, concurrency, state machines, or complex types (`"security": true` when auth/payments/crypto/migrations/security) |
| `sonnet` | Explicit override only for high-ambiguity architectural cores (use sparingly) |

## Workflow

1. **Inspect context:** Read all attached files, snippets, `AGENTS.md`, package manifests, test scripts, schemas, domain rules, and any `.agents/ui/design-system.json` handoff. Note contradictions between requirements and existing code.
2. **Clarification gate (max 1 turn):** Pause ONLY if non-discoverable product decisions (behavior, breaking APIs, scope) or critical missing repo context (file tree, key interfaces, test runner) block an accurate split. Keep questions brief and numbered; otherwise record minor defaults under `Assumptions` and proceed.
3. **Coalesce & slice DAG:**

   - Merge consecutive passes on the same `>250`-line file unless a behavioral checkpoint requires separation.
   - Avoid throwaway shims: migrate callers in-task when `<=8` files, or bundle contract + server + callers.
   - Batch uniform mechanical sweeps and test migrations into one `flash-lite` or `flash` task.
   - Sort topologically. Declare `needs` whenever a task consumes another's output, even across disjoint files. Keep disjoint tasks independent so `execute-plan` packs clean parallel waves.
   - Trace every `Upstream contracts` entry to verified existing code or an earlier task's `Contracts produced`.
   - Anchor `Read first` as `path:start-end` or `path (symbol)` for every file `>250` lines.
   - Distill `AGENTS.md`, package manager, and test/lint rules into 1-3 lines for `[STATIC PREFIX]`.
   - **Design System handoff (when `.agents/ui/design-system.json` is present for UI tasks):**
     - Append the compact `[UI STATIC PREFIX]` (from `node <ui-ds.mjs> prefix --ds <path>` or derived deterministically from the JSON) to `Static prefix conventions` so the orchestrator and every UI worker share cached tokens, DAG paths, glossary, and multi-scope rules without repo discovery.
     - For each UI `[TASK]` card, include only that task's archetype and `L2`/`L3` contracts (from `node <ui-ds.mjs> slice --ds <path> --archetype <id> --blocks <ids>`) inside `Upstream contracts`; never leak sibling tasks or unrelated contracts.
     - Wire deterministic UI auditing into UI task `check` or `finalCheck` argv when the `ui-ds.mjs` path is verified in the repo (e.g., `["node", "<verified-path>/ui-ds.mjs", "audit", "<target>", "--ds", ".agents/ui/design-system.json"]`).

4. **Self-audit (mandatory before output):**

   - [ ] All paths, symbols, and argv checks are grounded (or tagged `[VERIFY]` / preceded by `T0` `scout`).
   - [ ] `needs` forms an acyclic DAG; `id` values are unique (`^[a-z0-9][a-z0-9._-]{0,63}$`).
   - [ ] All `files` are exact, repo-relative, non-ignored, non-symlink, and exclude `.env*` (except `.env-example`).
   - [ ] Every task in the JSON manifest maps 1-to-1 to a `[TASK]` card with matching `id`, `files`, and `check`.
   - [ ] Zero firewall leaks in any `[TASK]` card; all 9 required fields appear in exact order.
   - [ ] If `design-system.json` was provided, `[UI STATIC PREFIX]` is present and every UI card carries only its scoped archetype + `L2`/`L3` contracts.

5. **Emit output** in the exact structure below.

## Output contract

1. **Overview table:** `ID | Needs | Tier | Security | Files | Check`
2. **Assumptions & `[VERIFY]` items** (concise bullets).
3. **Static prefix conventions** (1-3 lines + `[UI STATIC PREFIX]` block when UI Design System handoff applies) + optional **API & Anchor Digest** (`<=40` lines, exact verified signatures/ranges).
4. **Execution manifest JSON** (ready for `node "$GATE" init "$MANIFEST"`):

```json
{
  "id": "{{plan-slug}}",
  "parallel": 2,
  "commitMode": "per-task",
  "finalCheck": ["{{bin}}", "{{arg1}}"],
  "tasks": [
    {
      "id": "T1",
      "title": "{{short imperative goal}}",
      "needs": [],
      "files": ["{{src/exact-path.ts}}"],
      "acceptance": ["{{observable acceptance criterion}}"],
      "check": ["{{bin}}", "{{scoped-arg}}"],
      "security": false
    }
  ]
}
```

5. **Firewall-safe `[TASK]` cards** (one per task, 9 fields in exact order):

```text
Task ID: {{T1}}
Orientation (context only): {{1 firewall-safe sentence}}
Objective & acceptance criteria: {{exact observable deliverables and edge cases}}
Upstream contracts: {{exact verified exports, types, paths, UI archetype/block slice, or "None"}}
Read first: {{exact paths or path:start-end slices}}
Allowed write-set: {{["src/exact-path.ts"]}}
Do not touch: {{explicit boundary or "None"}}
Known pitfall: None
Local check: {{single isolated read-only check command, or "Orchestrator-only"}}
```
