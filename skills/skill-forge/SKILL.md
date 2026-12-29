---
name: skill-forge
description: Design, audit, or refactor a harness-agnostic skill. Use when creating a new skill or tightening an existing SKILL.md (e.g., "create a skill", "turn this into a skill", "improve this skill", "refactor this skill", "audit SKILL.md"). Do not use to run a skill or execute the workflow directly.
---

# Skill forge

```text
GATE -> VERIFY -> ARCHITECT_OR_AUDIT -> SCRIPT_AND_TEST? -> AUTHOR_OR_REFACTOR -> AUDIT -> EMIT
```

## Hard invariants

- **Triggers:** Keep `description` compact (`<=350` chars, loaded in every prompt). Include (1) exact `Use when...` intent, (2) concise English natural-language trigger phrases (e.g., `"create a plan"`, `"let's plan"`). Do not duplicate across languages since models match cross-lingually; add non-English cues only for untranslatable local/domain terms. Include (3) `Do not use...` boundaries against sibling skills and direct task execution.
- **Single Source of Truth (SSOT):** Every rule lives in exactly one section. Never duplicate rules across invariants, workflow steps, or comments. Repeat a rule only across an isolation boundary (e.g., a worker card that cannot read `SKILL.md`).
- **Context & format fit:** Omit intros repeating `description`. Use canonical technical terms, imperative verbs, and `{{PLACEHOLDER}}` syntax. Replace nested conditional prose with decision/transition tables; use a 1-line flow for lifecycle, atomic `NEVER`/`MUST` bullets for invariants, and `text`-fenced pseudocode (labeled non-runnable) only where strict order or JSON field bindings matter. Keep orchestrators thin: audit diffs/files in scripts at 0 tokens and inspect raw content only on warnings or high-risk flags. For multi-worker skills, freeze a byte-identical `[STATIC PREFIX]` per worker role and bound large-file reads.
- **Portability & host awareness:** Express dependencies by capability (shell, filesystem, declared MCP), never vendor UI actions, proprietary slash commands, or hardcoded sibling names. Adapt packaging to the target host: bundle zero-dep scripts and tests inside the skill's `scripts/` directory (`{{SKILL_DIR}}/scripts/`) for local shell/coding harnesses so each skill is self-contained for `npx skills add`, or pure Markdown (`SKILL.md` + `references/`) for chat-only hosts that disallow executable scripts.
- **Zero-trust script kernel:** Offload deterministic state, path/glob/CSV escaping, locking, validation, diffs, and heuristic checks to a zero-dependency script in the skill's `scripts/` directory (prefer Node ESM `.mjs` or Python 3 over fragile Bash) emitting pure JSON on `stdout` and concise errors on `stderr`. Never mix raw text and JSON on `stdout`.
- **Progressive disclosure:** Default to a single compact `SKILL.md` (`<=150` lines). Move bulky templates, worker cards, schemas, or rare failure runbooks into `references/*.md` with explicit load triggers ("load once before step X" or "load on demand on error").
- **Host boundary:** Do not rebuild host orchestration primitives such as Code Mode, subagent spawning, model-call loops, or saved-tool runners inside a skill. Use the host's native tools for orchestration and keep skills to instructions, judgment, and standalone reusable scripts.
- **Direct dispatch & safety:** Bind actions to verified tool/CLI invocations, exact parameters, and order. Define explicit recovery/fallback paths for failures, rate limits, and destructive mutations; require confirmation or dry-run preview before irreversible, external, or destructive actions.

## Architecture decision matrix

| Signal | Design choice |
| --- | --- |
| Purely deterministic, zero LLM judgment | Stop; emit a standalone script instead of a skill. |
| Single-purpose prompt/domain rules (`<=150` lines) | Single `SKILL.md` only. |
| Bulky templates, subagent cards, or rare error paths | `SKILL.md` + `references/*.md` with explicit on-demand load triggers. |
| Multi-step state, Git/file safety, parsing, or high-volume auditing (shell host) | `SKILL.md` + `scripts/<gate>.mjs` (zero-deps, pure JSON stdout, zero-token heuristics) + `scripts/<gate>.test.mjs`. |
| Complex branching (`>=3` tiers, retries, or error states) | Explicit decision/transition table instead of nested prose bullets. |
| High-context loops or subagent orchestration | Keep orchestrator thin and freeze a byte-identical `[STATIC PREFIX]` per worker role. |

## Audit & refactor diagnostic matrix

| Defect found in draft | Required refactor |
| --- | --- |
| Abstract `description` lacking trigger phrases, or bloated (`>350` chars / multi-language duplicates) | Trim to `<=350` chars with concise English trigger phrases plus `Use when` / `Do not use` boundaries. |
| Prose explaining shell escaping, CSV formatting, diff filtering, or state tracking | Offload to a stateful zero-dep script (`scripts/*.mjs` or `.py`) with pure JSON `stdout` and temp-fixture tests. |
| Fragile or bloated Bash (`>200` lines of array/TSV plumbing) | Rewrite as zero-dep Node ESM (`.mjs`) or Python 3 (`.py`) with `shell: false` subprocess calls. |
| Nested prose bullets for retries, tiers, or multi-branch routing | Replace with a flat decision/transition table with explicit budget and next action. |
| Pseudocode inside runnable language fences (`ts`/`py`) or prose disguised as `//` comments | Convert prose comments to flat lists; label orchestration pseudocode `non-runnable` in a `text` fence. |
| Raw diff/file dumps into orchestrator on every step | Move heuristic checks into the script; inspect raw diffs only on script warnings or flagged high-risk tasks. |
| Missing or broken references, unverified flags, or hardcoded missing helper paths | Verify against local tools/files; remove dead paths; tag unverifiable runtime specifics `[UNVERIFIED]`. |
| Contradictory thresholds or duplicated rules across sections | Align thresholds and enforce SSOT across `SKILL.md` and `references/`. |

## Workflow

1. **Gate & audit:**
   - Inspect workspace for existing skills, scripts, and conventions. If an existing skill covers the workflow, switch to audit/refactor mode instead of creating a duplicate.
   - Apply the Architecture decision matrix: if purely deterministic, emit a standalone script; otherwise confirm target host (local shell harness vs. chat-only Markdown host).
   - For an existing skill, run `"{{SKILL_DIR}}/scripts/audit-skill.sh" <path/to/SKILL.md>` if available (`{{SKILL_DIR}}` is the folder containing this `SKILL.md`); otherwise audit inline against the Audit & refactor diagnostic matrix, recording size, frontmatter validity, trigger coverage, duplication, context bloat, missing failure paths, and host compatibility.
   - Ask at most one brief clarification round, only for non-discoverable constraints (goal, inputs, output contract, destructive/external side effects).
2. **Verify dependencies:** Enumerate every referenced MCP tool, CLI, API, or path before authoring or rewriting:
   - **MCP / Tools:** Inspect active schemas in context; bind exact names and required parameters.
   - **CLIs:** Run `<bin> --help` (and subcommand `--help`) via shell.
   - **Code / APIs:** Read local repo files or lockfiles first; fetch external docs only if absent locally.
   - Tag unverifiable items `[UNVERIFIED]`; never infer flags, paths, or behavior.
3. **Architect or refactor & offload determinism:**
   - Separate always-needed rules (`SKILL.md`) from on-demand `references/*.md` and deterministic scripts in the skill's `scripts/` directory.
   - When creating or upgrading scripts (shell hosts), write zero-dep scripts first in the skill's `scripts/` directory with strict input validation, safe path/symlink/secret guards (`.env*` blocked except `.env-example` if applicable), `shell: false` for child commands, and pure JSON `stdout`.
   - Syntax-check (`node --check`, `python3 -m py_compile`, `sh -n`) and write/run automated temp-fixture tests (`node --test` / `pytest`) covering happy path, scope violations, boundary/privacy guards, and failure/recovery paths.
4. **Author or rewrite `SKILL.md` & `references/`:**
   - Structure `SKILL.md` in clean order: 1-line flow -> Config/paths -> Hard invariants -> Tables (tiers/routing/modes if needed) -> Protocol -> Handover/Output contract.
   - Enforce all Hard invariants, fixing ordering bugs, threshold mismatches, and missing edge cases.
   - Keep every `references/*.md` self-contained and linked by relative path from `SKILL.md` with its exact load trigger.
5. **Validate & re-audit:**
   - **Collision & trigger check:** Compare `description` against sibling skills; verify it stays compact (`<=350` chars) with non-overlapping English trigger phrases and tight `Use when` / `Do not use` boundaries.
   - **SSOT & grammar check:** Eliminate duplicated rules, ambiguous placeholders, and runnable-looking fences around pseudocode.
   - **Failure trace:** Walk one failure path end-to-end (missing input, non-zero exit, out-of-scope edit, or tool error) and verify an explicit recovery path exists.
   - **Lint:** Verify valid YAML frontmatter (`name`, `description`), relative links, placeholder clarity, and compact size. Run `"{{SKILL_DIR}}/scripts/audit-skill.sh" <path/to/SKILL.md>`.
6. **Emit output:** Return the file tree, `SKILL.md`, any `references/`, any added scripts under `scripts/`, and a terse verification summary (`Verified`, `Unverified`, `Tested`; add `Offloaded` and `Trimmed` for refactors).
