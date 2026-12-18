# Design system contracts, tokens & governance

## 1. Visual direction ("Theme 0") & 3-tier tokens

- **Theme 0 stance:** Aesthetic posture & base density (compact utility, editorial, high-contrast field, desktop workbench); elevation/material model (flat borders, tonal surfaces, native vibrancy, or shadows); shape/radius language; iconography spec (library/symbol set, stroke weight, base sizes, active fill vs outline); color-budget rule (where primary/accent is allowed vs forbidden).
- **Tier 1 (`ref.*`):** Raw palette, type scale, spacing steps, radii, motion curves with concrete Theme 0 values. NEVER consumed directly by `L1-L4`.
- **Tier 2 (`sys.*`):** Semantic roles remapped by themes and light/dark modes:
  - Surfaces & mandatory contrast pairs (`canvas`, `surface`, `surface-subtle`, `primary`/`on-primary`, `accent`/`on-accent`, status tones `success`/`warning`/`danger` + subtle variants with paired foregrounds). On shadcn/`@effectcn`, map onto existing `--background`/`--card`/`--primary`/`--primary-foreground`/`--destructive` and patch only missing roles (`--success`, `--warning`, subtle variants, closed `z-index` ladder, `--comp-*`).
  - Borders & interactive states (`hover`, `active`, `selected`, `disabled`, `focus-ring`).
  - Closed layering ladder (`base`, `sticky`, `dropdown`, `overlay`, `modal`, `toast`; CSS `z-index` on Web, native presentation channels on Non-CSS Desktop) + layout bounds (max-width, gutters, safe-area/titlebar insets).
  - Semantic motion durations + reduced-motion degradation.
- **Tier 3 (`comp.*`):** Structural contracts (row min-height, sheet/dialog header height, hit-target min `>=44px` touch/web-mobile or `>=32px` pointer-only desktop, bottom bar/titlebar clearance, density presets). Omit non-essential tokens in `Lite`.
- **Typography & closed glossary:** Named text roles, truncation/wrapping rules, `tabular-nums` for comparable figures, centralized formatter ownership (`L0b`), and closed UI glossary (`Canonical term | Forbidden synonyms`).

## 2. 5-layer dependency DAG & composition rules

| Layer | Responsibility | Allowed imports |
| --- | --- | --- |
| `L0a` Visual Tokens | Token definitions (`tokens.css`/`globals.css` or DTCG JSON / native theme module) | None |
| `L0b` UI Foundations | Pure formatters, status-to-tone maps, copy glossary registry | None (or `L0a` types) |
| `L1` Primitives | Headless behavior + styled base controls (keyboard nav, focus, a11y, hit targets). Web/Effect UI: `effect/ui/kit` wrapped in owned `#ui/*`. Non-CSS: native widgets wrapped with `L0a`. Zero domain nouns. | `L0` |
| `L2` Patterns & Layouts | Domain-agnostic structural containers (`AppShell`, `PageHeader`, `SectionCard`, `DataList`, `ActionSheet`, `FilterBar`, `ErrorCard`, `EmptyState`, `SkeletonBlueprint`) and composite controls (`DataTable`, `ConfirmDialog`, `ToastStack`, `Combobox`, `CommandPalette`) | `L0-L1` |
| `L3` Domain Blocks | Reusable domain components shared across 2+ screens; zero implicit mutations or hardcoded navigation | `L0-L2` |
| `L4` Screens / Routes | Data loading, active scope, permission checks, mutation orchestration, assembly of `L2`+`L3`. Zero raw colors, inline formatters, or ad-hoc overlays. | `L0-L3` |

- **Cross-cutting homes:** Declare exact module homes for theme provider, portal/overlay root (or native panel host), and icon registry.
- **Spacing & escape-hatch ban:** Parent controls outer placement/margins; child controls internal padding. In Tailwind/shadcn, keep `cn()`/`className` open in `L1` for `L2`/`L3` composition, but lock `L2`/`L3` APIs to typed `variant`/`mode` props + slots and ban arbitrary color/height/style overrides from `L4`.
- **Framework composition:**
  - *Effect UI:* Stateless presentation via pure `h`-builder view helpers with typed slot children; stateful multi-step flows via self-contained `Html.component` (`Model` + `UiSchema.TaggedEnum` `Message` + pure `update` + `Command`), verified via `Story`/`Scene`/`HtmlPlay` tests.
  - *Other frameworks:* Pure slot-based presentation components vs single tagged state machine for multi-step stateful flows.

## 3. Window classes, navigation & archetypes

- **Window classes:** Define `Compact` (mobile/narrow), `Medium` (tablet/split), and `Expanded` (desktop/wide) across navigation chrome (bottom tabs vs rail vs sidebar/menubar), overlay presentation (bottom sheet vs centered dialog vs side sheet/inspector), and row density. Desktop targets add minimum window size, resizable split panes, and keyboard shortcut map.
- **State persistence:** Specify URL-persisted state (Web: filters, tabs, pagination, shareable drawers) or window/session-persisted state (Desktop) vs ephemeral state, plus back-navigation behavior per viewport.
- **Archetypes (3-5 max):** Map every route/view to a canonical blueprint (e.g., Overview, List/Catalog, Detail/Workspace, Editor/Form, Report/Analytics) with exact reading order and slot composition.
- **Role matrix (multi-role apps):** Map each role's scope, privilege cue, primary CTA, priority queue, and visible blocks on shared screens.

## 4. Executable component contracts (`L2` & `L3`)

Every core `L2` pattern and `L3` domain block MUST define:

- **Reuse map:** Exact consumer screens.
- **Slots & typed contract:** Named slots (`leading`, `title`, `meta`, `badges`, `trailing`, `footer`) and minimal typed inputs/events (or Effect UI `Message` outputs). Use slots or discriminated mode unions instead of screen-specific boolean flags.
- **Domain invariants:** Business/UX rules visually enforced by the block.
- **Non-responsibilities:** Logic excluded from the block (business math, global permission checks, implicit mutations, cross-screen routing).

## 5. Resilience states, feedback, forms & accessibility

| State | Required behavior |
| --- | --- |
| `Loading` | Geometry-faithful skeleton matching loaded layout; never show premature empty copy. |
| `Error` | Specific failure copy + retry trigger; critical totals/metrics NEVER silently fall back to `0`. |
| `Empty` | Distinguish true empty history from zero filter matches (with reset CTA); compact single-line empty bar on overview screens. |
| `Ready` | Scope, records, aggregates, and permitted actions strictly agree. |
| `Saved / Mutated` | Single confirmation announcement, targeted invalidation, and focus restoration. |
| `Partial / Degraded` | Isolate failures to block-level `ErrorCard` instead of blanking the whole screen. |
| `Refetch / In-flight` | Keep visible data mounted during background refresh or pending/optimistic mutations (no skeleton flash). |
| `Long-running (>2s)` | Determinate/indeterminate progress, duplicate-trigger lock, safe cancel or background completion. |
| `Timeout / Reconciling` | High-stakes/legally binding mutations (payments, signatures) require client idempotency keys; on drop/timeout enter `"Verifying status..."` and query server truth before allowing retry (never blind double-submit). |
| `Forbidden / Offline` | Explicit hidden vs disabled-with-reason policy; offline banner and write lock. |

- **Feedback & destructive friction:** Map severity to surface (inline field error, banner, toast, badge, blocking modal) and destructive actions to friction tier (undo toast vs simple confirm vs high-friction typed/context confirm).
- **Form invariants:** Labels above inputs, blur validation on touched fields, submit reveals all errors, draft preserved on failure, dirty-state close guard, double-submit lock.
- **Accessibility thresholds:** `4.5:1` text contrast, `3:1` control contrast, non-color state encoding (icon/label + color), explicit focus-visible indicator, live announcements (`aria-live` / OS AX), zero horizontal overflow at min width, `200%` text-zoom / OS dynamic font scaling tolerance, full keyboard nav + focus restoration.
- **Multi-scope / high-stakes invariants:** Clear prior state immediately on scope switch; require an explicit context-lock banner inside write, sign, or export flows.

## 6. Rollout, mechanical governance & validation gate

- **Rollout:** `Greenfield`: `L0 -> L1 -> L2 -> first vertical slice`. `Brownfield`: vertical slices (`M1..Mn`) per shared `L3` block; migrate all consumer screens and delete legacy markup in the same slice.
- **Mechanical guardrails:**
  - *Web / Tailwind / shadcn:* Lint/style rules (or `ui-ds.mjs audit --ds .agents/ui/design-system.json`) banning raw hex/rgb/hsl and raw Tailwind palette utilities outside `L0a`, banning inline formatters outside `L0b`, banning arbitrary `z-[*]`/`z-50` outside the closed ladder, enforcing DAG import boundaries, headless flow tests (`HtmlPlay` in Effect UI), and deterministic viewport checks (`390px`, `768px`, `1280px`).
  - *Desktop Non-CSS:* Compile-time typed token checks (zero inline color/font literals outside `L0a`), DAG module boundaries, keyboard/shortcut contract tests, and multi-window-size snapshots.
- **Real-user & assistive-tech gate:** Require (1) brief comprehension checks with representative users on domain copy/critical flows, and (2) manual keyboard-only + screen-reader pass (VoiceOver/TalkBack/NVDA) across overlays, forms, and drill-downs.
- **Evolution protocol:** Promotion to `L3` (rule of 2 real uses), adding vs reusing a token, and component deprecation without coexisting `v1`/`v2`.

## 7. Machine Handoff Schema (`design-system.json` v1.0)

Emit at the end of every `Greenfield` / `Brownfield` spec for saving at `.agents/ui/design-system.json`. Validated by `node scripts/ui-ds.mjs validate --ds .agents/ui/design-system.json`.

```json
{
  "schemaVersion": "1.0",
  "project": "{{project-slug}}",
  "targetBinding": "web-effect-ui",
  "theme": {
    "darkSelector": "[data-mode=\"dark\"]",
    "archetypeDefault": "app-workflow",
    "surfaceTiers": ["bg-background", "bg-card", "bg-muted", "bg-popover"],
    "semanticTokens": [
      "bg-background", "text-foreground", "bg-card", "text-card-foreground",
      "bg-muted", "text-muted-foreground", "border-border", "border-input",
      "bg-brand", "text-brand-foreground", "bg-destructive", "text-destructive-foreground"
    ],
    "allowedZIndex": ["z-base", "z-sticky", "z-dropdown", "z-overlay", "z-modal", "z-toast"],
    "cdnVars": {
      "light": { "--background": "#f8fafc", "--foreground": "#0f172a", "--card": "#ffffff", "--brand": "#0f172a" },
      "dark": { "--background": "#0b1120", "--foreground": "#f8fafc", "--card": "#111827", "--brand": "#f8fafc" }
    }
  },
  "paths": {
    "tokensFile": "{{src/styles/tokens.css}}",
    "formattersDir": "{{src/lib/formatters}}",
    "primitivesDir": "{{src/ui}}",
    "patternsDir": "{{src/patterns}}",
    "domainBlocksDir": "{{src/blocks}}",
    "screensDir": "{{src/screens}}",
    "uiAddCommand": ["pnpm", "ui:add"]
  },
  "primitives": ["Button", "Dialog", "Sheet", "Field", "Select", "Tabs", "Badge", "Skeleton"],
  "glossary": [
    { "canonical": "{{CanonicalTerm}}", "forbidden": ["{{ForbiddenSynonym}}"] }
  ],
  "multiScope": {
    "enabled": false,
    "scopeNoun": "{{ScopeNoun}}",
    "contextBanner": "{{ScopeLockBanner}}",
    "roleCue": "{{HeaderRoleBadge}}",
    "highStakesFlows": ["{{flow-slug}}"]
  },
  "archetypes": {
    "list-catalog": {
      "layout": "PageHeader + FilterBar + DataTable/VirtualList + Sheet detail",
      "urlState": ["q", "status", "page", "sort"]
    }
  },
  "contracts": [
    {
      "id": "{{BlockName}}",
      "layer": "L3",
      "path": "{{src/blocks/block-name.ts}}",
      "slots": ["leading", "title", "meta", "badges", "trailing"],
      "variants": ["compact", "expanded"],
      "invariants": ["{{Domain/UX invariant}}"],
      "nonResponsibilities": ["{{Excluded logic}}"]
    }
  ]
}
```

Rules for `design-system.json`:

- Every path MUST match section 2/3 ground truth (tag unverified paths in `Assumptions`, never invent broken paths in `Brownfield`).
- Every `L2`/`L3` block defined in section 5 MUST have a matching entry in `contracts` (`layer: "L2" | "L3"`).
- Omit `cdnVars` only for `Desktop/Native (Non-CSS)` bindings.
