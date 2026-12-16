---
name: improve-skill
description: Audit, verify, and refactor a skill proposal or existing SKILL.md into a compact, deterministic, harness-agnostic spec. Use when tightening triggers, verifying MCP/CLI steps, cutting token bloat, or offloading logic to scripts. Do not use to run a skill or author one from scratch without a draft.
---

## Workflow

1. **Baseline Audit:** For an existing `SKILL.md`, run `scripts/audit-skill.sh <path>` to capture size, frontmatter, and anti-pattern flags before reasoning.
2. **Verify Dependencies:** Enumerate every referenced MCP, CLI, API, or path and verify ground truth before rewriting:
   - **MCP / Tools:** Inspect active tool schemas in context; bind exact names and required parameters.
   - **CLIs:** Run `<bin> --help` (and subcommand `--help`) via shell.
   - **Code / APIs:** Read local repo files or lockfiles first; fetch external docs only if absent locally.
   - Tag anything unverifiable as `[UNVERIFIED]`; do not infer flags or behavior.
3. **Offload Determinism:** Extract repeatable parsing, validation, formatting, or multi-step shell chains into self-contained files under `scripts/`. Syntax-check each extracted script (`sh -n`, `node --check`, `python3 -m py_compile`).
4. **Refactor & Re-Audit:** Rewrite `SKILL.md` enforcing all invariants below, fixing ordering bugs and missing edge cases. Re-run `scripts/audit-skill.sh` on the result.
5. **Emit Output:** Return the refactored `SKILL.md`, extracted scripts, and a terse changelog (`Verified`, `Offloaded`, `Trimmed`).

## Invariants

- **Triggers:** `description` states exact `Use when...` conditions and `Do not use...` boundaries where adjacent skill overlap is likely.
- **Compression:** Omit intros repeating `description`. Use canonical technical terms, imperative verbs, and flat lists; drop boilerplate and obvious examples.
- **Portability:** Express dependencies by capability (shell, filesystem, declared MCP), never vendor UI actions, proprietary slash commands, or model names.
- **Direct Dispatch:** Bind actions to verified tool/CLI invocations, parameters, and order. Replace vague verbs with concrete calls.
- **Script-First:** Prefer `execute script -> parse concise stdout` over multi-turn LLM loops whenever logic is deterministic.
