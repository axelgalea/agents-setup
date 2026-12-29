---
name: ui-craft
description: "Build, refactor, and polish Effect UI components, views, and HTML CDN prototypes with Tailwind v4 and effectcn. Use whenever the task creates, builds, scaffolds, refactors, or prototypes components, forms, dialogs, layouts, tables, dashboards, screens, or full views for systems built with Effect UI (effect/ui, effect/ui/html, effect/ui/kit) or effectcn, including standalone runnable HTML previews using Effect UI from a CDN. Do not use for Tailwind-only projects without Effect UI, React or Vue components, architecture-only design-system specs without code, or backend-only Effect services."
---
# UI Craft (Effect UI)

Workflow: select delivery mode, choose component level, compose and style, test or preview, verify gotchas.

## Establish the visual direction

1. Inspect the supplied reference and the product's `DESIGN.md` when available. Look in `.agents/ui/DESIGN.md` or the project's established location. Identify which parts of the reference the user wants to carry over.
2. Verify the active theme, fonts, shared component exports and a representative view. Use the guide for design intent and the code for available APIs. If they disagree, identify the difference before choosing what to reuse.
3. For a planned task, follow its `Read first`, `Upstream contracts` and allowed write-set. Report missing dependencies that fall outside it. Never assume a planned component already exists.
4. Apply each source only to the choices assigned to it. If the user borrows a site's typography and a poster's palette, keep the product's own layout and controls. Use the defaults below only for open choices. Preserve keyboard access, hit areas, legibility and task behavior.

For a new family of screens, implement one representative view and compare it with the reference before applying the design elsewhere. If there is no reference or guide, use the closest existing view and the user's main task to set priorities.

## Select delivery mode

| Mode | Trigger | Output contract |
| --- | --- | --- |
| **Project TypeScript (default)** | Production components, wrappers, screens, refactors | Modular `.ts` files targeting the latest stable `effect` release (`effect/ui`, `effect/ui/html`, `effect/ui/kit`), Tailwind CSS v4, `tailwind-merge`, `#ui/*` and `#lib/*` imports, `strict: true` + `exactOptionalPropertyTypes: true`, plus deterministic `Story`/`Scene`/`HtmlPlay` tests for stateful units. |
| **Standalone HTML Prototype** | Visual preview, interactive mockup, or CDN demo | Single self-contained `.html` using Tailwind v4 Play CDN (`@tailwindcss/browser@4`), `<style type="text/tailwindcss">` with `effectcn` semantic tokens and `@theme inline`, a `<script type="importmap">` pinning every `effect` subpath to the exact same `esm.sh` version, plain ESM JS (no TS annotations, no JSX), and mounting via `Layer.launch(BrowserHost.mount(App, {}, container)).pipe(Effect.runFork)`. **ALWAYS render/preview it interactively** whenever the host provides a web preview/canvas, alongside the full self-contained CDN file; in CLI hosts, note local static server usage if `file://` blocks ESM. |

## Reference loading triggers

Load only the references required for the active task:

| File | Load when |
| --- | --- |
| [references/visual-and-layout.md](references/visual-and-layout.md) | Styling, tokens, dark mode, typography, responsive/mobile transforms, tables, a11y, motion, or visual polish |
| [references/effect-ui-patterns.md](references/effect-ui-patterns.md) | Writing or refactoring Effect UI `.ts` code, TEA state, `Command`/`Subscription`, forms, or tests |
| [references/resilience-and-states.md](references/resilience-and-states.md) | Wiring async queries, mutations, errors, high-stakes flows (payments/signatures), destructive actions, or multi-scope screens |
| [references/standalone-cdn-prototype.md](references/standalone-cdn-prototype.md) | Building a single-file HTML/CDN interactive preview |

## Compose the view

Choose the lowest component level that meets the requirement. Unnecessary `Html.component` instances add state and runtime overhead.

| Level | Pattern | Use for | Core rules |
| --- | --- | --- | --- |
| **L1** | Stateless view functions | Pure layout and display (`Card`, `Badge`, `Alert`, `PageHeader`, `Section`) | Accept `h: Html.H` + `options`; return a chainable HTML builder (`h.section.class(cn(...))`). |
| **L2** | Styled `effect/ui/kit` wrappers (`effectcn`) | Standardizing styling over headless primitives (`Button`, `Checkbox`, `Dialog`, `Menu`, `Select`, `Tabs`, `DatePicker`, `FileDrop`, `SortableList`, `VirtualList`) | Export `...Variants`; type parts with `Component.Headless.Parts<typeof Kit>`; expose `options.element` for single-node kit composition; style states with `data-*` attributes. |
| **L3** | Stateful `Html.component` | Local state, form validation, async commands, subscriptions, or full screens | Define `props`, `model`, `message`, `events` with `Schema` + `UiSchema.TaggedEnum`; props down and `$.emit(...)` events up; past-tense messages; immutable `$.evolve(...)`; injectable `Layer`-backed `Command`/`Subscription`; derive loading from `h.isRunning(MyCommand)`. |
| **L4** | Slots vs. custom headless | Structural frame with parent regions (`slots`) or parent-owned markup with child behavior/ARIA (`headless`) | Slot updates patch only the slot without re-running child `view`. **NEVER combine `slots` and `headless` in the same component.** |

- Check existing shared UI first. Fix shared issues at their source when in scope. Use the project's verified installation command only when a missing dependency is needed and installation is in scope.
- Let screens coordinate data, permissions, mutations and routing. Shared UI can depend on theme and formatting helpers. It must never import screens. Keep single-use arrangements local until another use shares the responsibility.
- Parents own placement and gaps. Children own internal spacing. Expose typed sizes, variants and named slots for repeated variations. Avoid screen-specific booleans and arbitrary color overrides.

## Hard invariants

- **Effect UI & TEA:** No JSX (chained `h` builders only). No direct `fetch`, `setTimeout`, `localStorage`, `document.querySelector`, or module-level `let` in UI/update; route effects via injected `Layer`-backed `Command`/`Subscription` and focus via `Html.ref` + `HtmlCommand`. Props down, `$.emit` events up (zero `Got*` wrappers or `Noop` messages). Attach `.key(...)` to every mapped or conditionally swapped child.
- **Model & pending state:** `Schema.Option` (zero `NullOr`/optional fields in `Model`), `Schema.Redacted` for secrets, one `UiSchema.TaggedEnum` for exclusive overlays/modes, `$.evolve`, `Match.tagsExhaustive`, and `h.isRunning(Cmd)` (zero `isLoading`/`isOpen` booleans).
- **Theme.** Use the project's semantic roles for shared colors, typography and layering. With `effectcn`, use semantic tokens (`bg-background`, `text-foreground`, `bg-card`, `text-card-foreground`, `bg-muted`, `text-muted-foreground`, `border-border`, `border-input`, `bg-brand`, `text-brand-foreground`, `bg-brand-soft`, `bg-brand-wash`, `bg-destructive`) and `data-mode`/`data-theme` instead of raw hex colors or decorative gradients. Keep raw theme values in the active stylesheet. Identify account roles and scope with persistent text or structure. Keep supported light and dark modes under user control.
- **A11y & semantics:** Native `<button>` and `<a href>` only (zero clickable `div`/`span`). Delegate ARIA, roving `tabindex`, focus traps, LIFO `Escape`, and focus restore to `effect/ui/kit`. Preserve focus on loading actions (`disabled: true`, `focusableWhenDisabled: true`, `aria-busy="true"`).

## Verify the result

Run before marking UI work complete:

1. **Static checks.** Run `node "{{SKILL_DIR}}/scripts/audit-ui.mjs" "{{CHANGED_UI_PATH}}"` when available (`{{SKILL_DIR}}` is the folder containing this `SKILL.md`, not the target repo's `scripts/`). Replace the placeholders with the skill directory and one or more changed UI paths. The script checks JS, TS and HTML with pattern matching. It skips CSS. If `filesScanned` is zero, check the paths or review the files manually. Exit 1 signals findings to review and exit 2 signals a command or file error. Verify import direction, shared formatters and theme usage against the project.
2. **Type and behavior tests.** For TypeScript projects, run the project's type check and applicable `Story`, `Scene` or `HtmlPlay` tests for state transitions, errors and concurrent commands.
3. **Visual comparison.** Render at the reference width and state. Compare each assigned property against its source and check retained elements against the existing product. Start with reading order, column edges, line breaks, density and media crops where applicable. Verify a second size and a case absent from the reference.
4. **Usability.** Check narrow and wide layouts, supported modes, text zoom at 200%, keyboard navigation, focus restoration and rendered contrast. Try empty, sparse, dense and long content where applicable. Report what you could not verify.
