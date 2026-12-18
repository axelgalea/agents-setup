---
name: design-system-spec
description: "Architect a durable, skinnable Design System, composable UI specification, and machine-readable design-system.json handoff from product requirements or an existing codebase across Web (Tailwind CSS, shadcn/@effectcn, Effect UI/UI Kit, React) and Desktop/Native non-CSS targets. Use when defining UI architecture, Theme 0 visual direction, 3-tier token systems (optionally seeded from an existing brand guide), platform styling bindings, canonical screen layouts, domain component contracts (slots and state matrices), migration roadmaps, or UI governance rules, or when auditing an existing design system spec. Emits spec documents, contract snippets, and design-system.json only. Do not use for single-feature PRDs, implementation task graphs, applying corporate branding to documents, writing application UI code directly (use ui-craft), or one-off visual mockups."
---

# Design system spec

```text
CLASSIFY -> DISCOVER_AND_CLARIFY? -> TOKENS_AND_DAG -> ARCHETYPES_AND_CONTRACTS -> RESILIENCE_AND_GOVERNANCE -> HANDOFF_JSON -> SELF_AUDIT -> EMIT
```

Load [references/contracts-and-governance.md](references/contracts-and-governance.md) once before drafting sections 2-8 or executing an `Audit`.

## Modes, scale & target binding

Select all three before drafting:

| Axis | Options | Scope / Rule |
| --- | --- | --- |
| **Mode** | `Greenfield` \| `Brownfield` \| `Audit` | `Greenfield`: full spec + bootstrap + `design-system.json`. `Brownfield`: empirical drift audit + full spec + vertical migration slices (`M1..Mn`) + `design-system.json`. `Audit`: gap report only (never rewrite valid sections). |
| **Scale** | `Lite` \| `Full` | `Lite` (MVP / <8 screens): compact Theme 0 (`ref` + `sys`; `comp` minimal), 2-3 archetypes, minimal guardrails. `Full` (multi-role/tenant or 8+ screens): full 3-tier tokens, 3-5 archetypes, role matrices, full resilience + CI governance. |
| **Target Binding** | `Web (CSS/Tailwind)` \| `Desktop (Web-hosted)` \| `Desktop/Native (Non-CSS)` | `Web`: extend existing Tailwind/shadcn/`@effectcn` CSS without duplicating built-in semantic pairs (`--primary`, `--destructive`); `L1` = headless kit (`effect/ui/kit`/Radix/Base UI) wrapped in owned `#ui/*`. `Desktop Web`: Web + desktop ergonomics (`>=32px` pointer controls or `44px` hybrid, menubar/shortcuts/titlebar safe areas). `Non-CSS`: W3C DTCG JSON or typed native structs (zero CSS vars, native presentation channels, `pt`/`dp`, OS AX/UIA/ATK). |

## Hard invariants

- **Spec & handoff artifacts only:** NEVER write full application screen code or one-off visual mockups (hand off to `ui-craft` for implementation).
- **Ground truth & empirical gate:** Never invent paths, CLI flags, or symbol names; tag unverifiable items `[UNVERIFIED]`. If `Brownfield` runs without repo access, mark rollout `Draft (Blocked on Repo Audit)` and emit the exact audit checklist.
- **Theme != Role:** Light/dark mode is strictly a user/accessibility preference (`OS sync` + manual toggle remapping Tier 2 tokens), NEVER a role or permission indicator. Differentiate privileged roles with a persistent structural cue (header banner/badge).
- **Theme isolation:** A visual refresh edits `L0a` (Tier 1/Tier 2) only, with zero changes to `L3`/`L4`.
- **Downward-only 5-layer DAG:** `L0a` (Tokens) <- `L0b` (Formatters/Glossary) <- `L1` (Primitives) <- `L2` (Patterns/Layouts) <- `L3` (Domain Blocks, rule of 2+ screens) <- `L4` (Screens/Routes). Ban raw colors, inline formatters, arbitrary `z-*`, and style escape hatches in `L4`.
- **Executable contracts only:** Never emit bare component filename lists. Every `L2`/`L3` block specifies reuse map, typed slots/inputs/events (banning screen-specific boolean flags like `isHomePreview`), domain invariants, and explicit non-responsibilities.
- **Machine-readable SSOT handoff:** Every `Greenfield` and `Brownfield` spec MUST end with a valid `design-system.json` (`schemaVersion: "1.0"`, recommended path `.agents/ui/design-system.json`) synchronized 1-to-1 with sections 2-7 so `ui-craft`, `create-plan`, and `execute-plan` workers consume tokens, paths, glossary, archetypes, and contracts without repo discovery.
- **Binary clarification cap:** Stop and ask at most 4 concise questions ONLY if non-inferable blockers are missing (target platforms, frontend/styling stack, visual direction/brand inputs, role/multi-scope boundaries). State defaults for everything else in an `Assumptions` table and proceed.

## Workflow

1. **Discover ground truth:**
   - Extract actors/roles, critical user journeys, locale/formatting rules, brand inputs, and multi-tenant/regulatory invariants.
   - **Brownfield inspection (empirical):** Quantify (1) dependency manifest, (2) token/theme entrypoints, (3) route tree & `#ui/*` primitives, and (4) Quantitative Drift Snapshot (counts of raw hex/arbitrary colors, raw Tailwind palette classes outside `L0a`, duplicate formatters, fragmented overlays, style escape hatches in `L4`). Prefer running `ui-ds.mjs audit` when shell access is available.
2. **Clarify blockers (at most 1 turn, max 4 questions)** if any of the 4 non-inferable blockers is missing.
3. **Draft specification & `design-system.json`** following [references/contracts-and-governance.md](references/contracts-and-governance.md) across all sections for the active Mode, Scale, and Target Binding.
4. **Run Self-Audit** (and `node scripts/ui-ds.mjs validate --ds <path>` when shell is available) and fix every defect before emitting.

## Output contract

- **`Greenfield` / `Brownfield` section order:**
  1. `Context, Mode, Target Binding & Assumptions` (+ Drift Snapshot or `Draft (Blocked on Repo Audit)` checklist)
  2. `Theme 0 Visual Direction & 3-Tier Tokens` (canonical model + concrete target snippet + closed glossary table)
  3. `5-Layer DAG & Composition Rules` (headless/native mapping + spacing/escape-hatch bans + framework state/slot rules)
  4. `Window Classes, Navigation & Screen Archetypes` (+ Role Matrix if multi-role; + desktop shortcuts/window bounds if Desktop)
  5. `Component Contracts (L2 & L3)` (structured contract cards/tables + minimal slot/prop/Message type snippets)
  6. `Resilience, Feedback, Forms & Accessibility` (5 core states + production edge states including Long-running & Timeout/Reconciling)
  7. `Rollout Plan, Mechanical Governance & Validation Gate`
  8. `Machine Handoff (.agents/ui/design-system.json)` (exact schema v1.0 JSON matching sections 2-7 for `ui-craft` / `create-plan` / `execute-plan`)
- **`Audit` section order:** `Executive Verdict` -> `Gap Matrix (Severity | Area | Missing/Broken Contract | Concrete Fix)` -> `Priority Remediation Sequence`.

## Self-audit

- [ ] Target Binding matches actual stack (Web extends shadcn/Tailwind without duplicating pairs; Non-CSS emits zero CSS assumptions).
- [ ] Theme 0 defines visual stance, contrast pairs, interactive states, closed layering ladder, and decouples light/dark mode from roles.
- [ ] Every role and critical journey maps to an archetype and `L3` contract (zero orphan components between catalog and rollout).
- [ ] High-stakes workflows specify long-running progress and idempotent timeout reconciliation.
- [ ] Visual theme refresh touches `L0a` only, zero `L3`/`L4` changes.
- [ ] Brownfield rollout includes empirical drift counts or explicit `Draft (Blocked on Repo Audit)` checklist.
- [ ] Governance pairs automated lint/type/contract/viewport checks with real-user comprehension and keyboard/screen-reader validation.
- [ ] `design-system.json` (v1.0) matches every path, token, glossary rule, multi-scope invariant, archetype, and `L2`/`L3` contract in the spec with zero drift.
