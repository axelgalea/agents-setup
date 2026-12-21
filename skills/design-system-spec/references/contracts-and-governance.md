# Design system contracts, tokens & governance

## 1. Visual direction ("Theme 0") & 3-tier tokens

- **Theme 0 stance:** Aesthetic posture & base density (compact utility, editorial, high-contrast field, desktop workbench); elevation/material model (flat borders, tonal surfaces, native vibrancy, or shadows); shape/radius language; iconography spec (library/symbol set, stroke weight, base sizes, active fill vs outline); color-budget rule (`>=90%` calm neutral chrome in work apps; primary/accent reserved for 1 focal CTA + semantic signal).
- **Tier 1 (`ref.*`):** Raw OKLCH palette, type scale, spacing steps, radii, motion curves in `.agents/ui/tokens.dtcg.json`. NEVER consumed directly by `L1-L4`.
- **Tier 2 (`sys.*`):** Semantic roles remapped by themes and light/dark modes (`$value` = light, `$extensions.mode.dark` = dark):
  - Surfaces & mandatory contrast pairs (`background`/`foreground`, `card`/`card-foreground`, `popover`/`popover-foreground`, `primary`/`primary-foreground`, `secondary`/`secondary-foreground`, `muted`/`muted-foreground`, `accent`/`accent-foreground`, `destructive`/`destructive-foreground`, plus extended status tones `success`/`warning`/`info` and subtle variants with paired foregrounds). On shadcn/`@effectcn`, map onto built-in semantic variable names and add only missing roles.
  - Borders & interactive states (`border`, `input`, `ring`, `hover`, `active`, `selected`, `disabled`).
  - Closed layering ladder (`base`, `sticky`, `dropdown`, `overlay`, `modal`, `toast` — compiled to `@utility z-*` on Tailwind v4, native presentation channels on Non-CSS Desktop) + layout bounds (max-width, gutters, safe-area/titlebar insets).
  - Semantic motion durations (`fast`, `normal`, `slow`) + automatic `prefers-reduced-motion` degradation.
- **Tier 3 (`comp.*`):** Structural contracts (row min-height, sheet/dialog header height, hit-target min `>=44px` touch/web-mobile or `>=32px` pointer-only desktop, bottom bar/titlebar clearance, density presets). Omit non-essential tokens in `Lite`.
- **Typography & closed glossary:** Named text roles, truncation/wrapping rules, `tabular-nums` for comparable figures, centralized formatter ownership (`L0b`), and closed UI glossary (`Canonical term | Forbidden synonyms`).

## 2. 5-layer dependency DAG & composition rules

| Layer | Responsibility | Allowed imports |
| --- | --- | --- |
| `L0a` Visual Tokens | Compiled token CSS (`tokens.css` from `tokens.dtcg.json`) or native theme module | None |
| `L0b` UI Foundations | Pure `Intl` formatters, status-to-tone maps, copy glossary registry | None (or `L0a` types) |
| `L1` Primitives | Headless behavior + styled base controls (keyboard nav, focus, a11y, hit targets). Web/Effect UI: `effect/ui/kit` wrapped in owned `#ui/*`. Non-CSS: native widgets wrapped with `L0a`. Zero domain nouns. | `L0` |
| `L2` Patterns & Layouts | Domain-agnostic structural containers (`AppShell`, `PageHeader`, `SectionCard`, `DataList`, `ActionSheet`, `FilterBar`, `ErrorCard`, `EmptyState`, `SkeletonBlueprint`) and composite controls (`DataTable`, `ConfirmDialog`, `ToastStack`, `Combobox`, `CommandPalette`) | `L0-L1` |
| `L3` Domain Blocks | Reusable domain components promoted at `>=2` consumer screens; zero implicit mutations or hardcoded navigation | `L0-L2` |
| `L4` Screens / Routes | Data loading, active scope, permission checks, mutation orchestration, assembly of `L2`+`L3`. Zero raw colors, inline formatters, or ad-hoc overlays. | `L0-L3` |

- **Cross-cutting homes:** Declare exact module homes for theme provider, portal/overlay root (or native panel host), and icon registry.
- **Spacing & escape-hatch ban:** Parent controls outer placement/margins; child controls internal padding. Keep `cn()`/`className` open in `L1` for `L2`/`L3` composition; lock `L2`/`L3` APIs to typed `variant`/`mode` props + named slots and ban arbitrary color/height/style overrides from `L4`.
- **Framework composition:**
  - *Effect UI:* Stateless presentation via pure `h`-builder view helpers with typed slot children; stateful multi-step flows via self-contained `Html.component` (`Model` + `UiSchema.TaggedEnum` `Message` + pure `update` + `Command.Service`), verified via `Story`/`Scene`/`HtmlPlay` tests.
  - *Other frameworks:* Pure slot-based presentation components vs single tagged state machine for multi-step stateful flows.

## 3. Window classes, navigation & archetypes

- **Window classes:** Define `Compact` (`390px`/mobile), `Medium` (`768px`/tablet), and `Expanded` (`1280px`/desktop) across navigation chrome (bottom tabs vs rail vs sidebar/menubar), overlay presentation (bottom sheet vs centered dialog vs side sheet/inspector), and row density. Desktop targets add minimum window size, resizable split panes, and keyboard shortcut map.
- **State persistence:** Specify URL-persisted state (Web: filters, tabs, pagination, shareable drawers) or window/session-persisted state (Desktop) vs ephemeral state, plus back-navigation behavior per viewport.
- **Archetypes (3-5 max):** Map every route/view to a canonical blueprint (e.g., Overview, List/Catalog, Detail/Workspace, Editor/Form, Report/Analytics) with exact reading order and slot composition.
- **Role matrix (multi-role apps):** Map each role's scope, privilege cue, primary CTA, priority queue, and visible blocks on shared screens.

## 4. Executable component contracts (`L2` & `L3`)

Every core `L2` pattern and `L3` domain block MUST define (in both `.agents/ui/design-system.json` and narrative spec):
- **Graph edges:** `uses` (exact `L1`/`L2` dependencies) and `consumers` (exact `L4` screens; `L3` requires `>=2`).
- **Slots, variants, events & states:** Named slots (`leading`, `title`, `meta`, `badges`, `trailing`, `footer`), typed `variants`, emitted `events` (or Effect UI `Message` outputs), and supported resilience `states`. Use slots or discriminated mode unions instead of screen-specific boolean flags.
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
- **Accessibility thresholds:** `4.5:1` text contrast, `3:1` control/focus contrast (enforced mechanically by `ds-sync.mjs`), non-color state encoding (icon/label + color), explicit focus-visible indicator, live announcements (`aria-live` / OS AX), zero horizontal overflow at min width, `200%` text-zoom / OS dynamic font scaling tolerance, full keyboard nav + focus restoration.
- **Multi-scope / high-stakes invariants:** Clear prior state immediately on scope switch; require an explicit context-lock banner inside write, sign, or export flows.

## 6. Rollout, mechanical governance & validation gate

- **Rollout:** `Greenfield`: `L0 (DTCG -> ds-sync apply) -> L1 -> L2 -> first vertical slice`. `Brownfield`: vertical slices (`M1..Mn`) per shared `L3` block — migrate all consumer screens and delete legacy markup in the same slice.
- **Mechanical guardrails:**
  - *Token & manifest gate:* `node scripts/ds-sync.mjs validate --ds .agents/ui/design-system.json` in CI (blocks contrast regressions, broken aliases, and broken contract graph edges).
  - *Web / Tailwind / shadcn:* `ui-ds.mjs audit` + lint rules banning raw hex/rgb/hsl and raw Tailwind palette utilities outside `L0a`, banning inline formatters outside `L0b`, banning arbitrary `z-[*]`/`z-50` outside the closed ladder, enforcing DAG import boundaries, headless flow tests (`Story`/`Scene`/`HtmlPlay`), and deterministic viewport checks (`390px`, `768px`, `1280px`).
  - *Desktop Non-CSS:* Compile-time typed token checks (zero inline color/font literals outside `L0a`), DAG module boundaries, keyboard/shortcut contract tests, and multi-window-size snapshots.
- **Real-user & assistive-tech gate:** Require (1) brief comprehension checks with representative users on domain copy/critical flows, and (2) manual keyboard-only + screen-reader pass (VoiceOver/TalkBack/NVDA) across overlays, forms, and drill-downs.
- **Evolution protocol:** Promotion to `L3` (rule of 2 real uses), adding vs reusing a token in `tokens.dtcg.json`, and component deprecation without coexisting `v1`/`v2`.
