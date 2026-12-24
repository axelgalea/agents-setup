---
name: effect-ui-component
description: "Generate reusable UI components, styled effect/ui/kit wrappers, complete interactive views, and single-file HTML CDN prototypes using Effect UI (effect/ui, effect/ui/html), Effect UI Kit (effect/ui/kit), effectcn (shadcn patterns), and Tailwind CSS v4. Use whenever the user asks to create, build, scaffold, refactor, or prototype components, forms, dialogs, layouts, dashboards, screens, or full views for systems built with Effect UI, effectcn, or Tailwind CSS, or asks for a standalone runnable HTML preview using Effect UI from a CDN. Do not use for React or Vue components, pure design-system architecture specs without code, or backend-only Effect services."
---

# Effect UI component

```text
SELECT_MODE -> CHOOSE_LEVEL -> COMPOSE_AND_STYLE -> TEST_OR_RENDER -> VERIFY_GOTCHAS
```

Load [references/patterns.md](references/patterns.md) before emitting TypeScript modules, test skeletons, or standalone HTML CDN prototypes.

## Delivery modes

| Mode | When to use | Output contract |
| --- | --- | --- |
| **Project TypeScript (default)** | Production components, wrappers, screens, or refactors | Modular `.ts` files targeting the latest stable `effect` release (`effect/ui`, `effect/ui/html`, `effect/ui/kit`), Tailwind CSS v4, `tailwind-merge`, `#ui/*` & `#lib/*` imports, `strict: true` + `exactOptionalPropertyTypes: true`, plus deterministic tests (`Story`/`Scene`/`HtmlPlay`) for stateful units. |
| **Standalone HTML Prototype** | Visual preview, interactive mockup, or CDN demo requested | Single self-contained `.html` file using Tailwind v4 Play CDN (`@tailwindcss/browser@4`), `<style type="text/tailwindcss">` with `effectcn` semantic tokens + `@theme inline`, `<script type="importmap">` pinning all `effect` subpaths to the exact same `esm.sh` version, plain ESM JS (no TS annotations, no JSX), and mounting via `Layer.launch(BrowserHost.mount(App, {}, container)).pipe(Effect.runFork)`. **ALWAYS render/preview it interactively** (via web preview/canvas tool when available) so the user can inspect it visually immediately, alongside the full self-contained CDN file. |

## 4-level reuse ladder

Start at the lowest level that satisfies the requirement (unnecessary `Html.component` instances add state and runtime overhead):

| Level | Pattern | When to use | Core rules |
| --- | --- | --- | --- |
| **L1** | Stateless view functions | Pure layout/display (`Card`, `Badge`, `Alert`, `PageHeader`, `Section`) | Accept `h: Html.H` + `options`; return chainable HTML builder (`h.section.class(cn(...))`). |
| **L2** | Styled `effect/ui/kit` wrappers (`effectcn`) | Standardize styling over headless primitives (`Button`, `Checkbox`, `Dialog`, `Menu`, `Select`, `Tabs`, `DatePicker`, `FileDrop`, `SortableList`, `VirtualList`) | Export `...Variants` helper; type parts via `Component.Headless.Parts<typeof Kit>`; expose `options.element` for single-node kit composition; style states via `data-*` attributes (`data-[checked]`, `data-[disabled]`, `data-[loading]`, `data-[starting-style]`, `data-[ending-style]`). |
| **L3** | Stateful `Html.component` | Local state, form validation, async `Command`s, `Subscription`s, or full screens | Define `props`, `model`, `message`, `events` with `Schema` + `UiSchema.TaggedEnum`; props down / `$.emit(...)` events up; past-tense messages (`ClickedSave`, not `SetLoading`); immutable `$.evolve(...)`; injectable `Layer`-backed `Command`/`Subscription`; derive loading UI from `h.isRunning(MyCommand)`. |
| **L4** | Slots vs. Custom Headless | Structural frame with parent regions (`slots`) OR parent-owned markup with child behavior/ARIA (`headless`) | Slot updates patch only the slot without re-running child `view`. **NEVER combine `slots` and `headless` in the same component.** |

## Hard invariants & gotchas

- **No JSX:** Build DOM trees strictly with chained `h` builders (`h.div.class(...).children(...)`).
- **No direct I/O in `update`:** NEVER call `fetch`, `setTimeout`, or `localStorage` directly in `update`; route all side effects through `Command` or `Subscription` so `Story`/`HtmlPlay` stay deterministic without mocks.
- **Semantic tokens only:** Style strictly with `effectcn` semantic tokens (`bg-background`, `text-foreground`, `bg-card`, `text-card-foreground`, `bg-muted`, `text-muted-foreground`, `border-border`, `border-input`, `bg-brand`, `text-brand-foreground`, `bg-brand-soft`, `bg-brand-wash`, `bg-destructive`) and `data-mode`/`data-theme`. Avoid raw hex colors or decorative AI-cliché gradients.
- **Stable keys & focus preservation:** Assign a stable `key` to repeated child components and whenever a prop change must reset child `Model`. For loading/temporarily blocked primary actions, pass `disabled: true`, `focusableWhenDisabled: true`, and `aria-busy="true"` so keyboard focus is preserved.
- **Strict optional properties:** Include explicit `| undefined` on optional TS properties (`exactOptionalPropertyTypes: true`). In standalone JS prototypes, omit keys with `undefined` values from kit option objects.
- **Single pinned `effect` version in CDN `importmap`:** All subpaths (`effect`, `effect/ui`, `effect/ui/html`, `effect/ui/kit`) MUST pin the exact same `effect@X.Y.Z` version on `esm.sh` to avoid duplicate runtime instances. Pin the latest stable release. Run `npm view effect version` to find it, and replace the version in the boilerplate if it is older. Note local static server requirement if browser `file://` blocks ESM.
- **Mount `BrowserHost` with `Layer.launch` + `Effect.runFork`:** `BrowserHost.mount(Component, props, container)` takes `(component, props, container)` (NOT `(container, component)`) and returns a lazy `Layer`. Calling `BrowserHost.mount(...)` alone does nothing and leaves `#app` blank — ALWAYS import `Effect` and `Layer` from `"effect"` and run `Layer.launch(BrowserHost.mount(App, {}, container)).pipe(Effect.runFork)`. Include a lightweight error fallback on `#app` in standalone HTML prototypes so CDN/CORS/runtime issues never fail silently as a blank screen.
- **Headless re-render isolation:** A headless component's `view` closure runs on every parent render; isolate it in a small wrapper when the parent updates on every keystroke.

## Deterministic tests (Project TypeScript mode)

- `Story.make(MyComponent, props)` + `TestClock` for pure `Model + Message + Command` transitions (`Story.explore` for concurrent command races).
- `Scene.make(MyComponent, props, { slots })` for slot-based components.
- `HtmlPlay` for end-to-end user interactions against in-memory `Layer`s (no browser required).
