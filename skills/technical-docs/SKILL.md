---
name: technical-docs
description: "Generate, migrate, or audit technical documentation for a single module, a batch of modules, or a full software system"
---

# Technical documentation

Produce accurate, self-contained technical documentation that an engineering team can use on day one to understand how a module or system works, why it behaves that way, and how to change it safely.

This skill works across repositories, models, and agent harnesses. It adapts to the target repository's conventions during discovery and degrades cleanly when subagents or external tools are unavailable.

## Non-negotiable rules

- **Single source of truth.** Each module document combines business rules and verified technical design so readers never need an older specification to understand the module. System-level rules and architecture live in transversal docs and are linked, never duplicated.
- **Verify against real code.** Check contracts, domain logic, server/backend, client/frontend, migrations, seeds, jobs, configuration, and tests before stating behavior. Cite real paths and checked line numbers. Never invent tests, rationale, owners, or approvals.
- **Label certainty explicitly.** Distinguish four states everywhere they matter:
  - Implemented (verified in code at the recorded commit).
  - Verified by executed tests (name the command, date, scope, and pass/skip/fail counts).
  - Proposed (agreed or suggested design not yet implemented or not yet rehearsed).
  - Pending confirmation (cannot be proven from the repository, such as production config, contracts, or historical intent).
  A test file path does not prove the test passed. If you did not run tests, say so.
- **No unsolicited code fixes.** When documentation uncovers a bug, race condition, or discrepancy, record it and report the concrete failure, likelihood, and fix cost to the user. Wait for authorization before editing application code.
- **Explicit approval gates.** Never delete or retire legacy specs, never commit, and never push without explicit user approval.
- **Git hygiene.** Inspect `git status` at start, record the base commit and uncommitted changes honestly, respect unrelated changes from other work, and never run `git stash` to move changes aside.
- **Writing quality.** Follow the target repository's style guide (such as `AGENTS.md`) when present. Otherwise apply plain engineering prose: active voice, present tense for current behavior, sentence-case headings, acronyms expanded on first use, descriptive link text, no temporal drift ("new", "currently", "soon" without a date or commit), and synthetic examples only (never real user or personal data).

## Read only the references needed

Load only the reference files that match the current task:

- Documenting or migrating a module: read [module-template.md](references/module-template.md).
- Documenting a full system, architecture, or multi-module migration: read [system-template.md](references/system-template.md).
- Writing Mermaid diagrams or proposing ADRs: read [diagrams-and-adr.md](references/diagrams-and-adr.md).
- Delegating to subagents, running a review pass, or working without subagents: read [orchestration-and-review.md](references/orchestration-and-review.md).

## Phase 0. Discovery

Before planning or launching subagents, inspect the repository to discover its real layout and conventions:

1. Check `git status --short` and `git rev-parse --short HEAD`. Note whether tracked or untracked changes affect the target scope.
2. Detect the output language from repo rules (such as `specs-preferred-language` in `AGENTS.md`), existing docs, or the user's prompt. Always write generated documentation in that target language, even though this skill's instructions are in English.
3. Locate existing documentation roots (`docs/modulos/`, `docs/modules/`, `docs/sistema/`, `docs/architecture/`, `docs/decisiones/`, `docs/decisions/`, `specs/modules/`, progress ledgers) and check for approved documents to use as live references for structure, naming, and rule ID prefixes (such as `RN-<MOD>-nn` or `BR-<MOD>-nn`).
4. Map code boundaries (monorepo packages, backend, frontend, desktop/mobile, contracts, migrations, test suites) and check how tests and linters run.
5. Check whether the project has domain compliance skills or quality matrices (for example data-protection skills, regulatory matrices, or ISO/IEC 25010 mappings). Apply them to the sensitive-data and quality section when relevant; omit regulatory framing when the system does not handle regulated data.

If the repository has no existing documentation directory, propose a clear target structure and confirm it with the user before writing multiple files.

## Modes of operation

Pick the mode that matches the user's request.

### Mode 1. Single module

Create a new module document or migrate one module from legacy specs into a unified document using [module-template.md](references/module-template.md).

Scale execution to module size, keeping every worker and the coordinator under 200k tokens:

- **Incremental update (existing migrated module).** Run `git diff <recorded-sha>..HEAD` on the module paths first. Inspect only changed files and patch only affected sections plus front matter metadata. For tiny diffs (under ~100 lines changed), skip the separate Reviewer and verify directly against `git diff` plus local static checks.
- **Small module (roughly under 15 relevant source files).** Build an exact file manifest with shell search (`rg` / file listing), skip the Explorer phase, dispatch one Writer directly under 200k tokens, run local static checks (`fmt`, `lint`, links, Mermaid syntax, RN traceability), run one independent Reviewer, and apply valid fixes.
- **Medium module (roughly 15 to 25 relevant source files).** Build the file manifest, run up to 3 parallel read-only Explorers writing compact cited notes, dispatch one Writer under 200k tokens, run local static checks, run one independent Reviewer, and apply valid fixes.
- **Large module (roughly 25 or more relevant source files, or would exceed ~150k tokens in one pass).** Build the file manifest and run up to 3 parallel read-only Explorers. Lock a shared document skeleton and a compact `run-state.md` ledger (capped under ~150 lines) with disjoint rule ID ranges and tasks sized to 80k to 150k tokens each. Dispatch Writers **sequentially (1 at a time)** in adaptive order, updating `run-state.md` in place after each slice. Assemble the final file, delete temporary slice files, run local static checks, and run sequential independent Review (one pass on the assembled doc if under ~150k tokens, or sequential domain-group passes if larger).

### Mode 2. Multiple modules or migration

Use this mode when documenting several modules or migrating legacy specs:

1. Start with a concise inventory of pending modules, showing existing sources and size. Recommend the next module (prioritize modules with sensitive data, critical auth/permissions, external integrations, or shared domain ownership).
2. Agree on scope with the user before starting. Default to finishing one module to closure before starting another unless the user approves a batch.
3. For each module, run Mode 1. Start a fresh coordinator session (or compact) between modules so coordinator context never crosses 200k tokens. If the repository tracks migration status in a progress file, update it only for completed milestones.
4. Present a short summary with a clickable link to the draft, test execution status, and open decisions.
5. Ask for approval before retiring legacy source files and updating all inbound links across the repository.

### Mode 3. Full system

Use this mode when asked to document a whole system or build its architecture using [system-template.md](references/system-template.md):

1. Map containers, deployment boundaries, data stores, external integrations, cross-cutting mechanisms, and modules through a deterministic file scan followed by up to 3 parallel read-only Explorers.
2. Produce or update the system architecture document following the 12 sections of arc42. Never turn `arquitectura.md` (or `architecture.md`) into a raw inventory of files or endpoints.
3. Produce or update transversal documents only when the scope calls for them (product overview, security and data boundaries, reliability and operations, interfaces and deployment, testing and change lifecycle, onboarding).
4. Keep module-specific rules, detailed schemas, and endpoint tables in module documents, linked from the system docs.

## Orchestration, models, and thinking levels

You are the coordinator. Keep your own context compact by delegating heavy code reading, drafting, and auditing to subagents and requesting concise structured summaries.

### Harness discovery, concurrency, and context budget

- Inspect the active harness before delegating (for example `orchestrator_capabilities` in T3 Code, configured subagent types in Claude Code, Codex, OpenCode, or Antigravity). Never invent model identifiers or provider names.
- **Parallel only for exploration, capped at 3.** Run at most 3 read-only Explorers concurrently. Run all writing, fixing, and review tasks sequentially (1 worker at a time).
- **200k token ceiling.** Keep every worker session and the coordinator under 200k total tokens. Target 80k to 150k tokens per worker task so you avoid both long-context penalties and over-splitting startup overhead. Require workers to write to disk and return 5-line receipts only.
- **Deterministic pre-scan and compact ledger.** Build exact file manifests with local search (`rg`/file list) before launching workers, skip Explorers for small scopes (under ~15 files), and coordinate sequential work through one compact `<scratch>/run-state.md` ledger (under ~150 lines) that workers update in place.
- **Zero-token checks before review.** Run local formatting, lint, link, Mermaid static syntax, and RN uniqueness checks before invoking the Reviewer.
- Respect provider quotas and rate limits. Spread roles across providers when possible. When a provider hits a limit, stop sending new calls to that provider and switch to another available provider in the same tier.
- If the harness does not support subagents, follow the sequential single-agent fallback in [orchestration-and-review.md](references/orchestration-and-review.md) using on-disk scratch briefs so exploration, drafting, and auditing remain cleanly separated.

### Role matrix

Select the model and thinking effort that match each role's actual cognitive demand. See [orchestration-and-review.md](references/orchestration-and-review.md) for brief templates, the `run-state.md` template, and escalation triggers.

| Role | Responsibility | Optimal thinking level | Suggested models (pick what the harness exposes) |
| --- | --- | --- | --- |
| Coordinator | Discovery, file manifest, `run-state.md`, adaptive task ordering, assembly, user decisions | Medium by default (Low for tiny diffs; High only for full-system architecture or cross-module contradictions) | Main session model (Sonnet, GPT 6.1 Sol, Gemini Pro or Neon; Hydrogen at `medium` for small modules and incremental updates) |
| Explorer (up to 3 parallel; skip if <15 files) | Read-only code, contract, schema, test, and spec extraction with `path:line` | Low by default for standard extraction (`minimal` for pure file/route inventories; `high` on DeepSeek v4.1 Flash 1214 when tracing permissions, state machines, or cross-file side effects) | OpenCode-Go DeepSeek v4.1 Flash 1214 (`low` default; `high` for complex logic), Google Hydrogen, Gemini Flash or Flash-Lite, Claude Haiku, Luna |
| Writer (sequential, 1 at a time) | Drafting full modules or slices and applying accepted review fixes | High by default on DeepSeek v4.1 Flash 1214 (drop to Low only for trivial/mundane tasks such as bulk renames or simple mechanical edits); Low by default on Hydrogen/Sonnet/Sol (Medium only for complex rules) | OpenCode-Go DeepSeek v4.1 Flash 1214 (`high` default), Google Hydrogen, Claude Sonnet 5.5, GPT 6.1 Sol (`low`) |
| Reviewer (sequential, 1 at a time; risk-tiered) | Independent semantic verification against code, tests, permissions, diagrams, and style | Skip on tiny diffs (<100 lines). Low for simple CRUD (100% critical paths + ~30% spot-check). Medium for standard modules. High strictly for security, auth, permissions, concurrency, payments, clinical or sensitive data, and cross-system audits | Cross-family: GPT 6.1 Sol (`low`/`medium`/`high`), Gemini Pro or Neon (`low`/`medium`/`high`), Sonnet (`low`/`medium`), or Hydrogen (`low` for simple CRUD) |

- **Cross-family review.** When multiple model families are available, pick a Reviewer from a different family than the Writer (for example DeepSeek, Gemini, or Sonnet writing with GPT 6.1 Sol reviewing, or Sol writing with Gemini Pro or Sonnet reviewing).
- **Reserve expensive models and High effort.** Use High effort or top-tier models only for high-risk modules, complex system trade-offs, or unresolved contradictions.

## Diagrams, ADRs, and review gates

- **Diagrams.** Use Mermaid (`flowchart` with C4 notation, `sequenceDiagram`, `erDiagram`, `stateDiagram-v2`). Never use `C4Component`. Every diagram needs a title, legend when colors or shapes carry meaning, and a short plain-text equivalent underneath. Validate diagrams using the three-tier strategy in [diagrams-and-adr.md](references/diagrams-and-adr.md): syntax prevention, zero-dependency static check, and optional parser or `mermaid-cli` only when already installed, configured in the repo, or explicitly needed. Never install dependencies into the project.
- **ADRs.** Store ADRs with global numbering in the repository's decisions directory using minimal MADR format. Do not create one ADR per business rule. Propose candidates that involve real alternatives, trade-offs, and revisit conditions, and wait for user selection before writing them.
- **Review loop.** Apply the risk-tiered review rules in [orchestration-and-review.md](references/orchestration-and-review.md) after local static checks pass (skip separate Reviewer on tiny diffs under ~100 lines; use `low` thinking with ~30% routine spot-check on simple CRUD; `medium` on standard modules; `high` on high-risk modules). Fix valid Blocker and Important findings, then run at most one targeted re-check on fixed Blockers. Do not loop on Minor style nits.
- **Formatting and checks.** Run the repository's documentation or formatting checks (for example `fmt`, `lint`, or `docs:check`) after edits. Do not run full builds unless asked.
- **Handover to the user.** End with a concise summary containing the clickable link to the document, what tests were or were not executed, any code defects found (with concrete failure, likelihood, and fix cost), open decisions, and an explicit request for approval before retiring legacy sources or committing.
