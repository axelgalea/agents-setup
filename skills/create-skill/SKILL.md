---
name: create-skill
description: Design, verify, and scaffold a high-precision, harness-agnostic skill (SKILL.md plus optional references/ and tested zero-dep scripts/) from scratch. Use when turning a repeated workflow, tool chain, orchestration loop, or domain procedure into a new skill with no existing draft. Do not use to audit or refactor an existing SKILL.md or draft proposal, or to execute the target workflow directly.
---

# Create skill

```text
GATE -> VERIFY -> ARCHITECT -> SCRIPT_AND_TEST? -> AUTHOR_SKILL -> AUDIT -> EMIT
```

## Hard invariants

- **Triggers:** `description` states exact `Use when...` conditions and `Do not use...` boundaries against sibling skills and direct task execution.
- **Single Source of Truth (SSOT):** Every rule lives in exactly one section. Never duplicate invariants inside workflow steps; repeat rules only across isolation boundaries (e.g., subagent cards that cannot read `SKILL.md`).
- **Context & compression:** Omit intros repeating `description`. Use canonical technical terms, imperative verbs, and `{{PLACEHOLDER}}` syntax. Match format to content: 1-line flow for lifecycle, tables for lookups/transitions, atomic `NEVER`/`MUST` bullets for invariants, and `text`-fenced pseudocode (labeled non-runnable) only when strict sequencing or JSON field bindings matter.
- **Portability & host awareness:** Express dependencies by capability (shell, filesystem, declared MCP), never vendor UI actions, proprietary slash commands, or hardcoded sibling names. Adapt packaging to the target host: emit zero-dep `scripts/` + tests for local shell/coding harnesses, or pure Markdown (`SKILL.md` + `references/`) for chat-only hosts that block executable scripts.
- **Zero-trust script kernel:** Offload deterministic state, validation, locking, diffs, and heuristic checks to a zero-dependency script (prefer Node ESM `.mjs` or Python 3 over fragile Bash) emitting pure JSON on `stdout` and concise errors on `stderr`. Never mix raw text and JSON on `stdout`.
- **Progressive disclosure:** Default to a single compact `SKILL.md` (`<=150` lines). Move bulky templates, worker cards, schemas, or failure runbooks into `references/` with explicit load triggers (e.g., "load once before step X" or "load on demand on error").
- **Direct dispatch & safety:** Bind actions to verified tool/CLI invocations, exact parameters, and order. Define explicit failure fallbacks and require confirmation or dry-run preview before irreversible, external, or destructive mutations.

## Architecture decision matrix

| Signal | Design choice |
| --- | --- |
| Purely deterministic, zero LLM judgment | Stop; emit a standalone script instead of a skill. |
| Single-purpose prompt/domain rules (`<=150` lines) | Single `SKILL.md` only. |
| Bulky templates, subagent cards, or rare error paths | `SKILL.md` + `references/*.md` with explicit on-demand load triggers. |
| Multi-step state, Git/file safety, parsing, or high-volume auditing (shell host) | `SKILL.md` + `scripts/<gate>.mjs` (zero-deps, pure JSON stdout, zero-token heuristics) + `scripts/<gate>.test.mjs`. |
| Complex branching (`>=3` tiers, retries, or error states) | Explicit decision/transition table instead of nested prose bullets. |
| High-context loops or subagent orchestration | Keep orchestrator thin (inspect raw diffs/files only on script warnings or high-risk flags) and freeze a byte-identical `[STATIC PREFIX]` per worker role. |

## Workflow

1. **Gate & discover:**
   - Inspect workspace for existing skills, scripts, and conventions. If an existing skill covers the workflow, stop and recommend updating it.
   - Apply the Architecture decision matrix: if purely deterministic, emit a standalone script; otherwise confirm target host (local shell harness vs. chat-only Markdown host).
   - Ask at most one brief clarification round, only for non-discoverable constraints (goal, inputs, output contract, destructive/external side effects).
2. **Verify dependencies:** Enumerate every MCP tool, CLI, API, or path before authoring:
   - **MCP / Tools:** Inspect active schemas in context; bind exact names and required parameters.
   - **CLIs:** Run `<bin> --help` (and subcommand `--help`) via shell.
   - **Code / APIs:** Read local repo files or lockfiles first; fetch external docs only if absent locally.
   - Tag unverifiable items `[UNVERIFIED]`; never infer flags, paths, or behavior.
3. **Author & test scripts (shell hosts only):**
   - Write zero-dep scripts first with strict input validation, safe path/symlink/secret guards (`.env*` blocked except `.env-example` if applicable), `shell: false` for child commands, and pure JSON `stdout`.
   - Syntax-check (`node --check`, `python3 -m py_compile`, `sh -n`) and write/run automated tests (`node --test` / `pytest` in temp fixtures) covering happy path, scope violations, and failure/recovery paths.
4. **Draft `SKILL.md` & `references/`:**
   - Structure `SKILL.md` in clean order: 1-line flow -> Config/paths -> Hard invariants -> Tables (tiers/routing/modes if needed) -> Protocol -> Handover/Output contract.
   - Keep every `references/*.md` self-contained and linked by relative path from `SKILL.md` with its exact load trigger.
5. **Validate before emitting:**
   - **Collision check:** Compare `description` against sibling skills and tighten `Use when` / `Do not use` boundaries.
   - **SSOT & grammar check:** Eliminate duplicated rules, ambiguous placeholders, and runnable-looking fences around pseudocode.
   - **Failure trace:** Walk at least one failure path (missing input, non-zero exit, out-of-scope edit, or tool error) and verify an explicit recovery path exists.
   - **Lint:** Verify valid YAML frontmatter (`name`, `description`), relative links, and compact size (run the repo's skill audit script if present).
6. **Emit output:** Return the file tree, `SKILL.md`, any `references/` and `scripts/` + tests, and a terse verification summary (`Verified`, `Unverified`, `Tested`).
