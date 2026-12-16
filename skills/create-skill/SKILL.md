---
name: create-skill
description: Design, verify, and scaffold a new harness-agnostic skill (SKILL.md and optional scripts) from scratch. Use when turning a repeated workflow, tool chain, or domain procedure into a new skill with no existing draft. Do not use to audit or refactor an existing SKILL.md or draft proposal, or to execute the target workflow directly.
---

## Workflow

1. **Gate & Discover:**
   - Inspect the workspace for existing skills, scripts, and conventions first. If an existing skill already covers the workflow, stop and recommend updating it instead.
   - If the task is purely deterministic with no LLM judgment required, stop and emit a standalone script instead of a skill.
   - Ask only for non-discoverable constraints (goal, inputs, output contract, mutating or external side effects).
2. **Verify Dependencies:** Enumerate every required MCP tool, CLI, API, or path and verify ground truth before authoring:
   - **MCP / Tools:** Inspect active tool schemas in context; bind exact names and required parameters.
   - **CLIs:** Run `<bin> --help` (and subcommand `--help`) via shell.
   - **Code / APIs:** Read local repo files or lockfiles first; fetch external docs only if absent locally.
   - Tag anything unverifiable as `[UNVERIFIED]`; do not infer flags, paths, or behavior.
3. **Minimize Footprint:** Default to a single `SKILL.md`. Add extra files only when justified:
   - `scripts/`: Deterministic parsing, validation, formatting, or multi-step shell chains.
   - Additional reference or template files: Only when bulky schemas or static templates would otherwise bloat `SKILL.md`; reference them by relative path for on-demand reads.
4. **Author & Smoke-Test Scripts:** Write required `scripts/` first, syntax-check each (`sh -n`, `node --check`, `python3 -m py_compile`), and run each against a sample or dry-run input.
5. **Draft & Validate `SKILL.md`:** Write `SKILL.md` enforcing all invariants below, then verify:
   - **Collision check:** Compare `description` against sibling skills in the workspace and tighten `Use when` / `Do not use` boundaries for any realistic overlap.
   - **Failure trace:** Walk one failure path (missing input, non-zero exit code, or tool error) and confirm an explicit fallback exists.
   - **Lint:** Validate YAML frontmatter (`name`, `description`), compact size, and relative paths (or run the repo's skill audit script if present).
6. **Emit Output:** Return the file tree, `SKILL.md`, created script and reference files, and a terse verification summary (`Verified`, `Unverified`, `Smoke-Tested`).

## Invariants

- **Triggers:** `description` states exact `Use when...` conditions and `Do not use...` boundaries against sibling skills and direct task execution.
- **Compression:** Omit intros repeating `description`. Use canonical technical terms, imperative verbs, and flat lists; keep `SKILL.md` compact to minimize context overhead.
- **Portability:** Express dependencies by capability (shell, filesystem, declared MCP), never vendor UI actions, proprietary slash commands, model names, or hardcoded sibling skill names.
- **Direct Dispatch:** Bind actions to verified tool/CLI invocations, exact parameters, and order. Replace vague verbs with concrete calls.
- **Script-First:** Prefer `execute script -> parse concise stdout` over multi-turn LLM loops whenever logic is deterministic.
- **Safety & Fallbacks:** Define explicit handling for missing inputs or failed calls, and require confirmation or a dry-run preview before irreversible, external, or destructive mutations.
