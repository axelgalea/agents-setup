---
name: create-plan
description: Use when turning a feature, refactor, spec or conversation into a task plan, JSON manifest and worker cards for execute-plan. Do not use to implement the change, execute a plan or handle a trivial edit.
---

# Create plan

Plan only. Inspect the supplied context and repository directly. Do not dispatch workers, edit project files or write implementation patches.

## Establish the facts

Read applicable `AGENTS.md` files, package scripts, relevant code, tests and contracts. Use `docs/ai/map.md` if present. If absent, work from verified examples. Ask once about blocking product decisions or missing context you cannot discover. Record minor defaults as assumptions.

Trace existing paths, exports and commands to evidence. Mark unknowns `[VERIFY]` and list the discovery needed before execution. Keep read-only discovery outside the manifest. If a later task needs generated output, add a dependency and resolve the details after its producer finishes.

## Split the work

- Order tasks by dependency. Add `needs` whenever a task consumes another's output, even across different files. Keep independent tasks parallel only when writes, imports and checks cannot interfere.
- Without an example for a new adapter, stateful API or test pattern, implement one representative module and its focused test first. Make related tasks depend on it and cite the result as a read-only example.
- Separate unrelated complex behaviors even in small files. Batch similar mechanical edits. Merge repeated passes on large files unless a checkpoint matters. Migrate callers with the contract where practical.
- Define observable acceptance criteria and edge cases. For public APIs, list the exact exports and variants allowed. Preserve existing contracts unless the plan calls for a change.
- Use exact repository-relative `files`, including tests, generated output, deletions and both sides of renames. Exclude ignored paths, symlinks, `.git` and `.env*` except placeholder-only `.env-example`. Treat `repos/` mirrors as read-only.
- Choose trusted, non-mutating argument arrays for `check` and `finalCheck`. No shell operators. Only docs or config tasks may use `check: []`. Always supply a nonempty `finalCheck`.

| Builder tier | Use for |
| --- | --- |
| `flash-lite` | Mechanical changes, simple styles, test migrations, docs or config |
| `flash` | Established patterns, usually 1 to 5 files |
| `flash-max` | First examples, complex types, state machines, concurrency, sensitive work or larger inseparable changes |
| `sonnet` | Explicit override for ambiguous architectural work |

Set `security` for auth, payments, crypto, migrations and other security-sensitive changes.

## Return the plan

1. Give an overview with `ID | Needs | Tier | Domain | Security | Files | Check`, assumptions and unresolved items. State `final_review` separately (default `auto`, also `always` or `skip`).
2. Give 1 to 3 lines of global conventions and one `[PREFIX:domain]` per active domain. Include only relevant invariants, examples and verified `pkg@version` mirror paths. Use `global` for shared work.
3. Emit JSON with a unique plan ID and unique task IDs matching `^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`. Defaults are shown below. Choose `parallel` between 1 and 4.

```json
{
  "id": "{{plan-id}}",
  "parallel": 2,
  "commitMode": "per-task",
  "finalCheck": ["{{executable}}", "{{argument}}"],
  "tasks": [{
    "id": "T1",
    "title": "{{imperative goal}}",
    "tier": "flash",
    "domain": "global",
    "needs": [],
    "files": ["{{exact-path}}"],
    "acceptance": ["{{observable result}}"],
    "check": ["{{executable}}", "{{argument}}"],
    "security": false
  }]
}
```

4. Emit one nine-line card per task in a single plain-text block. Separate cards with a blank line. Omit plan paths, `.agents/dev/`, task counts and future work. Match IDs and write-sets exactly. Use `None` for empty fields.

```text
Task ID: T1
Orientation (context only): {{one sentence}}
Objective & acceptance criteria: {{outcomes, edge cases and allowed exports}}
Upstream contracts: {{verified types, paths or producer outputs}}
Read first: {{paths, ranges and read-only examples}}
Allowed write-set: ["{{exact-path}}"]
Do not touch: {{boundaries}}
Known pitfall: None
Local check: {{isolated checks or Orchestrator-only}}
```

For files over 250 lines, use `path:start-end` or `path (symbol) [RESOLVE_RANGE]`. Prefer focused tests, file-scoped lint or `node "$CTX" check-ts <files>` for included TypeScript sources. Reserve `Orchestrator-only` for cases without a safe isolated check.

For UI work with `.agents/ui/design-system.json`, put the shared design rules in the UI prefix and only the relevant archetype and L2/L3 contracts in each card. Use the verified `ui-ds.mjs` commands `prefix --ds <path>` and `slice --ds <path> --archetype <id> --blocks <ids>`, or derive both from the JSON. Include `audit <target> --ds <path>` in a check when available.

Before handoff, check coverage, dependencies, card isolation and commands. If the checkout and execute-plan skill are available, set `CTX` to the absolute path of `ctx.mjs` in that skill's scripts directory. From the repository root, run `node "$CTX" validate-plan "$MANIFEST" "$CARDS"` on temporary JSON and plain card files outside the checkout. Omit code fences and headings from both files. Label unresolved plans as drafts.
