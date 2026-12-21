---
name: improve-skill
description: Audit, verify, and refactor a skill draft or existing SKILL.md into a compact, deterministic, harness-agnostic spec. Use when tightening triggers, cutting bloat, or offloading logic to scripts (e.g., "improve this skill", "refactor this skill", "audit SKILL.md"). Do not use to run a skill or author one from scratch.
---

# Improve skill

```text
AUDIT -> VERIFY_DEPS -> DECOMPOSE_AND_OFFLOAD -> REFACTOR -> RE_AUDIT -> EMIT
```

## Hard invariants

- **Triggers:** Keep `description` compact (`<=350` chars, loaded in every prompt). Include (1) exact `Use when...` intent, (2) 2–3 concise English natural-language trigger phrases (e.g., `"create a plan"`, `"let's plan"`)—do not duplicate across languages since models match cross-lingually, adding non-English cues only for untranslatable local/domain terms—and (3) `Do not use...` boundaries against sibling skills and direct task execution.
- **Single Source of Truth (SSOT):** Eliminate rules repeated across invariants, workflow steps, and comments. Duplicate a rule ONLY across an isolation boundary (e.g., a worker card that cannot read `SKILL.md`).
- **Format-to-content fit:** Replace nested conditional prose with decision/transition tables; use a 1-line flow diagram for lifecycle; use `NEVER`/`MUST` bullets for hard invariants; use `text`-fenced pseudocode (labeled non-runnable) only where strict execution order or JSON field bindings matter; use `{{PLACEHOLDER}}` syntax to prevent malformed templates.
- **Zero-trust script offloading:** Move deterministic state, path/glob/CSV escaping, locking, diffs, and heuristic checks out of LLM prose into zero-dependency scripts (prefer Node ESM `.mjs` or Python 3 over fragile Bash) emitting pure JSON on `stdout` and concise errors on `stderr`. Never mix raw text and JSON on `stdout`.
- **Progressive disclosure:** Keep `SKILL.md` compact (`<=150` lines). Move bulky templates, worker prompts, or rare failure runbooks into `references/*.md` with explicit load triggers ("load once before step X" or "load on demand on error").
- **Context & cache hygiene:** Keep orchestrators thin (audit diffs/files in scripts at 0 tokens; inspect raw content only on warnings or high-risk flags). For multi-worker skills, freeze a byte-identical `[STATIC PREFIX]` per role and bound large-file reads.
- **Portability & host awareness:** Express dependencies by capability (shell, filesystem, declared MCP), never vendor UI actions or proprietary slash commands. Respect target host constraints: keep scripts + tests for local coding harnesses, or pure Markdown (`SKILL.md` + `references/`) for chat-only hosts that disallow executable scripts.
- **Direct dispatch & safety:** Bind every action to verified tool/CLI invocations, exact parameters, and order. Ensure explicit recovery/fallback paths exist for failures, rate limits, and destructive mutations.

## Anti-pattern diagnostic matrix

| Defect found in draft | Required refactor |
| --- | --- |
| Abstract `description` lacking user trigger phrases, or bloated (`>350` chars / multi-language duplicates) | Trim to `<=350` chars with 2–3 concise English trigger phrases (non-English only for untranslatable local terms) + `Use when` / `Do not use` boundaries. |
| Prose explaining shell escaping, CSV formatting, diff filtering, or state tracking | Offload to a stateful zero-dep script (`scripts/*.mjs` or `.py`) with pure JSON `stdout` and temp-fixture tests. |
| Fragile or bloated Bash (`>200` lines of array/TSV plumbing) | Rewrite as zero-dep Node ESM (`.mjs`) or Python 3 (`.py`) with `shell: false` subprocess calls. |
| Nested prose bullets for retries, tiers, or multi-branch routing | Replace with a flat decision/transition table with explicit budget and next action. |
| Pseudocode inside runnable language fences (`ts`/`py`) or prose disguised as `//` comments | Convert prose comments to flat lists; label orchestration pseudocode `non-runnable` in a `text` fence. |
| Raw diff/file dumps into orchestrator on every step | Move heuristic checks into the script; inspect raw diffs only on script warnings or flagged high-risk tasks. |
| Missing/broken references, unverified flags, or hardcoded missing helper paths | Verify against local tools/files; remove dead paths; tag unverifiable runtime specifics `[UNVERIFIED]`. |
| Contradictory thresholds or duplicated rules across sections | Align thresholds and enforce SSOT across `SKILL.md` and `references/`. |

## Workflow

1. **Baseline audit:** Run the workspace's skill audit script if present; otherwise audit inline against the Anti-pattern diagnostic matrix, recording size, frontmatter validity, trigger-phrase coverage, duplication, context bloat, missing failure paths, and host compatibility.
2. **Verify dependencies:** Enumerate every referenced MCP tool, CLI, API, or path before rewriting:
   - **MCP / Tools:** Inspect active schemas in context; bind exact names and required parameters.
   - **CLIs:** Run `<bin> --help` (and subcommand `--help`) via shell.
   - **Code / APIs:** Read local repo files or lockfiles first; fetch external docs only if absent locally.
   - Tag anything unverifiable as `[UNVERIFIED]`; never infer flags or behavior.
3. **Decompose & offload determinism:**
   - Separate always-needed rules (`SKILL.md`) from on-demand `references/*.md` and deterministic `scripts/`.
   - When creating or upgrading scripts (shell hosts), syntax-check (`node --check`, `python3 -m py_compile`, `sh -n`) and add/run automated temp-fixture tests (`node --test` / `pytest`) covering happy path, boundary/privacy guards, and failure recovery.
4. **Refactor & re-audit:**
   - Rewrite `SKILL.md` (and `references/`) enforcing all Hard invariants, fixing ordering bugs, threshold mismatches, and missing edge cases.
   - Walk one failure path end-to-end and re-audit size, YAML frontmatter, compact trigger coverage (`<=350` chars), relative links, placeholder clarity, and trigger boundaries.
5. **Emit output:** Return the refactored `SKILL.md`, any updated/extracted `references/` and `scripts/` + tests, and a terse changelog (`Verified`, `Offloaded`, `Trimmed`, `Tested`).
