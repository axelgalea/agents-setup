---
name: design-system-spec
description: "Architect a skinnable Design System spec, W3C DTCG tokens, and agentic design-system.json v2 with CLI CSS sync. Use when creating a design system, defining tokens, or auditing UI architecture (\"design system spec\", \"token architecture\", \"audit UI drift\"). Do not use for writing app screens, single-feature PRDs, or corporate brand docs."
---
# Design system spec

```text
CLASSIFY -> DISCOVER_AND_CLARIFY? -> TOKENS_AND_DTCG -> CONTRACTS_AND_MANIFEST -> COMPILE_AND_AUDIT -> EMIT
```

Load [references/contracts-and-governance.md](references/contracts-and-governance.md) once before drafting architecture/contracts or executing an `Audit`. Load [references/schemas-and-compiler.md](references/schemas-and-compiler.md) before emitting `.agents/ui/tokens.dtcg.json`, `.agents/ui/design-system.json`, or running `scripts/ds-sync.mjs`. Human design rationale lives in [README.md](README.md) (do not load during agent execution unless the user asks for design theory).

## Modes, scale & target binding

Select all three before drafting:

| Axis | Options | Scope / Rule |
| --- | --- | --- |
| **Mode** | `Greenfield` \| `Brownfield` \| `Audit` | `Greenfield`: full spec + DTCG tokens + v2 manifest + CLI apply. `Brownfield`: empirical drift audit + full spec + vertical slices (`M1..Mn`). `Audit`: gap report only (never rewrite valid sections). |
| **Scale** | `Lite` \| `Full` | `Lite` (MVP / <8 screens): compact Theme 0 (`ref` + `sys`; `comp` minimal), 2-3 archetypes, minimal guardrails. `Full` (multi-role/tenant or 8+ screens): full 3-tier DTCG tokens, 3-5 archetypes, role matrices, full resilience + CI governance. |
| **Target Binding** | `Web (CSS/Tailwind)` \| `Desktop (Web-hosted)` \| `Desktop/Native (Non-CSS)` | `Web`: compile W3C DTCG OKLCH tokens via `scripts/ds-sync.mjs` into Tailwind v4 `@theme inline` + shadcn/`@effectcn` CSS (never duplicate built-in semantic pairs); `L1` = headless kit (`effect/ui/kit`/Radix/Base UI) wrapped in owned `#ui/*`. `Desktop Web`: Web + desktop ergonomics (`>=32px` pointer controls or `44px` hybrid, menubar/shortcuts/titlebar safe areas). `Non-CSS`: W3C DTCG JSON + typed native structs (zero CSS vars, native presentation channels, `pt`/`dp`, OS AX/UIA/ATK). |

## Hard invariants

- **Spec, tokens & manifest only:** NEVER write full application screen code or one-off visual mockups.
- **Compiled tokens (SSOT):** NEVER hand-author `tokens.css` when `tokens.dtcg.json` is active. Author `.agents/ui/tokens.dtcg.json` (W3C DTCG 2025.10, OKLCH) and `.agents/ui/design-system.json` (v2.0), then validate and compile via `node scripts/ds-sync.mjs apply`.
- **Mathematical contrast gate:** Every paired `background`/`foreground` token in light AND dark modes MUST pass WCAG 2.1 AA (`>=4.5:1` text, `>=3.0:1` UI controls/focus rings) verified by `ds-sync.mjs validate`.
- **Ground truth & empirical gate:** Never invent paths, CLI flags, or symbol names; tag unverifiable items `[UNVERIFIED]`. If `Brownfield` runs without repo access, mark rollout `Draft — Blocked on Repo Audit` and emit the exact audit checklist.
- **Theme != Role:** Light/dark mode is strictly a user/a11y preference (`OS sync` + manual toggle remapping Tier 2 tokens), NEVER a role or permission indicator. Differentiate privileged roles with a persistent structural cue (header banner/badge).
- **Theme isolation:** A visual refresh edits `.agents/ui/tokens.dtcg.json` (`L0a`) + re-runs `ds-sync.mjs apply` with zero changes to `L3`/`L4`.
- **Downward-only 5-layer DAG:** `L0a` (Tokens) <- `L0b` (Formatters/Glossary) <- `L1` (Primitives) <- `L2` (Patterns/Layouts) <- `L3` (Domain Blocks, rule of `>=2` consumer screens) <- `L4` (Screens/Routes). Ban raw colors, inline formatters, arbitrary `z-*`, and style escape hatches in `L4`.
- **Executable graph contracts:** Never emit bare component filename lists. Every `L2`/`L3` block specifies `uses`, `consumers`, `slots`, `variants`, `events`, `states`, `invariants`, and `nonResponsibilities` (banning screen-specific boolean flags like `isHomePreview`).
- **Binary clarification cap:** Stop and ask at most 4 concise questions ONLY if non-inferable blockers are missing (target platforms, frontend/styling stack, visual direction/brand inputs, role/multi-scope boundaries). State defaults for everything else in an `Assumptions` table and proceed.

## Workflow

1. **Discover ground truth:**
   - Extract actors/roles, critical user journeys, locale/formatting rules, brand inputs, and multi-tenant/regulatory invariants.
   - **Brownfield inspection (empirical):** Quantify (1) dependency manifest, (2) token/theme entrypoints, (3) route tree & `#ui/*` primitives, and (4) Quantitative Drift Snapshot (raw hex/arbitrary colors, raw Tailwind palette classes outside `L0a`, duplicate formatters, fragmented overlays, style escape hatches in `L4`). Prefer running a local audit script when shell access is available.
2. **Clarify blockers (at most 1 turn, max 4 questions)** if any of the 4 non-inferable blockers is missing.
3. **Author artifacts** following [references/contracts-and-governance.md](references/contracts-and-governance.md) and [references/schemas-and-compiler.md](references/schemas-and-compiler.md):
   - `.agents/ui/tokens.dtcg.json` — W3C DTCG 2025.10 3-tier tokens (`ref`, `sys` with light + dark modes in OKLCH, `comp`).
   - `.agents/ui/design-system.json` — v2.0 agentic manifest (paths, `install` adapter config, primitives, glossary, `multiScope`, archetypes, graph `contracts`, `governance`).
   - `.agents/ui/SPEC.md` (or chat spec) — human-readable narrative spec covering sections 1–7 below.
4. **Validate & sync (when shell is available):**
   - Run `node scripts/ds-sync.mjs validate --ds .agents/ui/design-system.json` (must exit `0` with zero contrast/schema/graph errors).
   - Run `node scripts/ds-sync.mjs apply --ds .agents/ui/design-system.json [--emit-registry]` to compile `tokens.css`, idempotently link `globals.css`, and optionally emit shadcn `registry:theme` JSON.
5. **Run Self-Audit** and fix every defect before emitting.

## Output contract

- **`Greenfield` / `Brownfield` deliverables:**
  1. `.agents/ui/tokens.dtcg.json` (W3C DTCG 2025.10, OKLCH, light + dark)
  2. `.agents/ui/design-system.json` (v2.0 agentic manifest)
  3. Narrative spec sections (`.agents/ui/SPEC.md`):
     - `1. Context, Mode, Target Binding & Assumptions` (+ Drift Snapshot or `Draft — Blocked on Repo Audit` checklist)
     - `2. Theme 0 Visual Direction & 3-Tier Tokens` (stance, color budget, closed glossary table)
     - `3. 5-Layer DAG & Composition Rules` (headless/native mapping + spacing/escape-hatch bans + framework state/slot rules)
     - `4. Window Classes, Navigation & Screen Archetypes` (+ Role Matrix if multi-role; + desktop shortcuts/window bounds if Desktop)
     - `5. Component Contracts (L2 & L3)` (graph contract cards + minimal slot/prop/Message type snippets)
     - `6. Resilience, Feedback, Forms & Accessibility` (5 core states + production edge states including Long-running & Timeout/Reconciling)
     - `7. Rollout Plan, Mechanical Governance & Validation Gate`
  4. Sync verification output (`ds-sync.mjs validate` / `apply` JSON summary, or exact runnable command if no shell).
- **`Audit` section order:** `Executive Verdict` -> `Gap Matrix (Severity | Area | Missing/Broken Contract | Concrete Fix)` -> `Priority Remediation Sequence`.

## Self-audit

- [ ] `ds-sync.mjs validate` passes (or exact DTCG + v2 schema + WCAG AA contrast pairs verified) with zero errors.
- [ ] Target Binding matches actual stack (Web compiles `@theme inline` + shadcn vars without duplicating built-in pairs; Non-CSS emits zero CSS assumptions).
- [ ] Theme 0 defines visual stance, contrast pairs, interactive states, closed layering ladder, and decouples light/dark mode from roles.
- [ ] Every role and critical journey maps to an archetype and `L3` contract (`consumers >= 2`, zero orphan `uses` refs).
- [ ] High-stakes workflows specify long-running progress and idempotent timeout reconciliation.
- [ ] Visual theme refresh touches `.agents/ui/tokens.dtcg.json` (`L0a`) only, zero `L3`/`L4` changes.
- [ ] Brownfield rollout includes empirical drift counts or explicit `Draft — Blocked on Repo Audit` checklist.
- [ ] Governance pairs automated lint/type/contrast/viewport checks with real-user comprehension and keyboard/screen-reader validation.
