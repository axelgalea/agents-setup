---
name: ui-craft
description: "Build, refactor, and polish Effect UI components, views, and HTML CDN prototypes with Tailwind v4 and effectcn. Use when coding UI screens, forms, tables, dashboards, or previews (\"build UI component\", \"polish screen\", \"HTML prototype\"). Do not use for React/Vue, architecture-only design system specs, or backend services."
---
# UI Craft (Effect UI)

```text
INGEST_DS_OR_LOCK -> ROUTE_MODE -> LOAD_REFS -> COMPOSE_IN_DAG -> VERIFY_GATE
```

## 0. Context Ingestion & Mode Routing

Resolve UI ground truth before writing code. Never invent parallel tokens, duplicate primitives, or mix icon sets.

| Context available | Required action |
| --- | --- |
| **`design-system.json` (v2.0 or v1.0) provided** (attached, explicit path, or `.agents/ui/design-system.json`) | **Skip repo discovery.** Load tokens (derived from linked `tokens.dtcg.json` in v2), `L0a`-`L4` paths, glossary, `multiScope`, archetypes, and `L2`/`L3` graph contracts (`node scripts/ui-ds.mjs prefix --ds <path>`). Ensure CSS tokens are compiled via `ds-sync.mjs apply` (or inject `ds-sync.mjs cdn` CSS in HTML CDN mode). |
| **`[UI STATIC PREFIX]` + slice injected** (worker under `execute-plan`) | **Skip discovery and stay inside write-set.** Follow the injected prefix and `Upstream contracts` strictly. |
| **No Design System handoff** (ad-hoc task) | Inspect `L0a` tokens, `src/ui` (`#ui/*`), and 1-2 sibling screens before coding. |

**Lock one surface archetype per view (never blend):**

- **App / Workflow:** Calm neutral (`>=90%` chrome), 1 accent, compact scannable, instant (`<=100ms`).
- **Dashboard / Data:** Strict grid, `tabular-nums`, right-aligned numbers, color = signal only.
- **Marketing / Editorial:** Deliberate whitespace, 1 focal point per fold, expressive display type.

**Select delivery mode:**

| Mode | Trigger | Output contract |
| --- | --- | --- |
| **Project TypeScript (default)** | Production components, wrappers, screens, refactors | Modular `.ts` targeting `effect` v4.2+, Tailwind CSS v4, `tailwind-merge`, `strict: true` + `exactOptionalPropertyTypes: true`, plus `Story`/`Scene`/`HtmlPlay` tests for stateful units. |
| **Standalone HTML Prototype** | Visual preview, interactive mockup, or CDN demo | Single self-contained `.html` using Tailwind v4 Play CDN + pinned `esm.sh` `importmap` + plain ESM JS + `BrowserHost.mount`. **ALWAYS render/preview it interactively** whenever the host provides a web preview/canvas, alongside the full self-contained CDN file; in CLI hosts, note local static server usage if `file://` blocks ESM. |

## Reference loading triggers

Load only the references required for the active task:

| File | Load when |
| --- | --- |
| [references/visual-and-layout.md](references/visual-and-layout.md) | Styling, tokens, dark mode, typography, responsive/mobile transforms, tables, a11y, motion, or visual polish |
| [references/effect-ui-patterns.md](references/effect-ui-patterns.md) | Writing or refactoring Effect UI `.ts` code (L1-L4), TEA state, `Command`/`Subscription`, forms, or tests |
| [references/resilience-and-states.md](references/resilience-and-states.md) | Wiring async queries, mutations, errors, high-stakes flows (payments/signatures), destructive actions, or multi-scope screens |
| [references/standalone-cdn-prototype.md](references/standalone-cdn-prototype.md) | Building a single-file HTML/CDN interactive preview |
| [references/ui-ds-script.md](references/ui-ds-script.md) | Bootstrapping or referencing the zero-dep `ui-ds.mjs` CLI (`validate`, `prefix`, `slice`, `audit`) and its `node:test` suite |

## 1. 5-Layer DAG & 4-Level Reuse Ladder

**Downward-only dependency DAG (NEVER import upward):**

| Layer | Responsibility | Allowed imports |
| --- | --- | --- |
| `L0a` Tokens | Compiled CSS semantic tokens (`tokens.css` from `.agents/ui/tokens.dtcg.json`), themes, closed `z-index` ladder | None |
| `L0b` Foundations | Pure `Intl` formatters, status-to-tone maps, closed copy glossary | `L0a` types |
| `L1` Primitives | Styled `effect/ui/kit` wrappers in `src/ui` (`#ui/*`); zero domain nouns | `L0` |
| `L2` Patterns & Layouts | Domain-agnostic containers (`AppShell`, `PageHeader`, `DataTable`, `FilterBar`, `EmptyState`, `ErrorCard`, `ConfirmDialog`) | `L0-L1` |
| `L3` Domain Blocks | Shared domain UI promoted at `>=2` screens; zero implicit mutations or hardcoded navigation | `L0-L2` |
| `L4` Screens / Routes | Data loading, active scope, permissions, mutations, `L2`+`L3` assembly; zero raw colors, inline formatters, or ad-hoc overlays | `L0-L3` |

**Component reuse ladder (start at the lowest level that fits):**

1. Reuse existing `src/ui` (`#ui/*`) component. Fix sizing, contrast, focus, or tap-target bugs at the source; never patch at call sites.
2. Install missing `effectcn` primitive via `install.uiAddCommand` (from `design-system.json` or `package.json`).
3. **L1 Stateless helper:** Pure `(h, ...)` function with generic `<M, C extends View.Children<M>>` for display/layout.
4. **L2 Kit wrapper:** Styled `effect/ui/kit` wrapper (`...Variants`, `Component.Headless.Parts<typeof Kit>`, `options.element`, `data-*` states).
5. **L3 Stateful `Html.component`:** Only for local state, `Command`s, `Subscription`s, lazy loading, or isolated failure boundaries (add a 1-line comment if hand-building a kit equivalent).
6. **L4 Slots vs. Headless:** Use `slots` for parent regions or `headless` for parent-owned markup. **NEVER combine `slots` and `headless` in the same component.**

**Composition boundaries:** Keep `cn()` open on `L1` primitives; lock `L2`/`L3` APIs to typed `variant`/`size`/`mode` unions and named slots (`leading`, `title`, `meta`, `badges`, `trailing`, `footer`) with zero boolean prop soup (`isCompact`, `hasFooter`, `isHomePreview`). Parents own `gap`; primitives ship zero outer `margin` and stay fluid (`w-full min-w-0`). Extract markup at `>=2` uses and class bundles at `>=3` uses.

## 2. Hard Invariants

- **Effect UI & TEA:** No JSX (chained `h` builders only). No direct `fetch`, `setTimeout`, `localStorage`, `document.querySelector`, or module-level `let` in UI/update; route effects via injected `Layer`-backed `Command`/`Subscription` and focus via `Html.ref` + `HtmlCommand`. Props down, `$.emit` events up (zero `Got*` wrappers or `Noop` messages). Attach `.key(...)` to every mapped or conditionally swapped child.
- **Model & pending state:** `Schema.Option` (zero `NullOr`/optional fields in `Model`), `Schema.Redacted` for secrets, one `UiSchema.TaggedEnum` for exclusive overlays/modes, `$.evolve`, `Match.tagsExhaustive`, and `h.isRunning(Cmd)` (zero `isLoading`/`isOpen` booleans).
- **Tokens & theme isolation:** Semantic tokens only (`bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary`, `bg-destructive`). **Theme != Role:** light/dark mode is strictly a user/a11y preference; distinguish privileged roles with a persistent structural cue (header banner/badge).
- **A11y & semantics:** Native `<button>` and `<a href>` only (zero clickable `div`/`span`). Delegate ARIA, roving `tabindex`, focus traps, LIFO `Escape`, and focus restore to `effect/ui/kit`. Preserve focus on loading actions (`disabled: true`, `focusableWhenDisabled: true`, `aria-busy="true"`).
- **Anti-slop:** Never ship purple/indigo SaaS gradients, neon glows, fake glassmorphism, hero banners in app screens, badge confetti, emojis as UI icons, nested cards, borders on every element, generic CTAs (`"Submit"`/`"OK"`/`"Click here"`), placeholders as labels, `"N/A"`/`"None"` filler (use typographic em-dash or omit), or stacked modals.

## 3. Verification Gate

Run before marking UI work complete:

1. **Static UI audit (when shell is available):** `node scripts/ui-ds.mjs audit <target-path> [--ds <design-system.json>]` (script source in [references/ui-ds-script.md](references/ui-ds-script.md)). Resolve all `error` findings (raw hex/palette colors, unregistered/arbitrary `z-*`, `100vh`, direct I/O, `document.querySelector`, inline formatters outside `L0b`, upward DAG imports).
2. **Type & behavior tests (Project TS):** Run repo typecheck (`tsgo`/`tsc`) and `Story`/`Scene`/`HtmlPlay` tests covering state transitions, errors, and concurrent command races.
3. **Viewport & a11y sweep:** Verify `390px`, `768px`, and `1280px` (`scrollWidth <= clientWidth`), light & dark modes, `200%` text zoom, keyboard-only navigation + focus restoration, and all 4 data shapes (empty, sparse, dense, extreme unbroken strings).
4. **Squint test:** Blur focus. Primary action, reading hierarchy, and surface separation must remain obvious without relying on borders or color alone.
