---
name: ui-craft
description: "Build, refactor, and polish Effect UI components, views, and HTML CDN prototypes with Tailwind v4 and effectcn. Use when coding UI screens, forms, tables, dashboards, or previews (\"build UI component\", \"polish screen\", \"HTML prototype\"). Do not use for React/Vue, architecture-only design system specs, or backend services."
---
# UI Craft (Effect UI)

## Establish the visual direction

1. Inspect the supplied reference and the product's `DESIGN.md` when available. Look in `.agents/ui/DESIGN.md` or the project's established location. Identify which parts of the reference the user wants to carry over.
2. Verify the active theme, fonts, shared component exports and a representative view. Use the guide for design intent and the code for available APIs. If they disagree, identify the difference before choosing what to reuse.
3. For a planned task, follow its `Read first`, `Upstream contracts` and allowed write-set. Report missing dependencies that fall outside it. Never assume a planned component already exists.
4. Apply each source only to the choices assigned to it. If the user borrows a site's typography and a poster's palette, keep the product's own layout and controls. Use the defaults below only for open choices. Preserve keyboard access, hit areas, legibility and task behavior.

For a new family of screens, implement one representative view and compare it with the reference before applying the design elsewhere. If there is no reference or guide, use the closest existing view and the user's main task to set priorities.

## Select delivery mode

| Mode | Trigger | Output contract |
| --- | --- | --- |
| **Project TypeScript (default)** | Production components, wrappers, screens, refactors | Modular `.ts` targeting the latest stable `effect` release, Tailwind CSS v4, `tailwind-merge`, `strict: true` + `exactOptionalPropertyTypes: true`, plus `Story`/`Scene`/`HtmlPlay` tests for stateful units. |
| **Standalone HTML Prototype** | Visual preview, interactive mockup, or CDN demo | Single self-contained `.html` using Tailwind v4 Play CDN + pinned `esm.sh` `importmap` + plain ESM JS + `BrowserHost.mount`. **ALWAYS render/preview it interactively** whenever the host provides a web preview/canvas, alongside the full self-contained CDN file; in CLI hosts, note local static server usage if `file://` blocks ESM. |

## Reference loading triggers

Load only the references required for the active task:

| File | Load when |
| --- | --- |
| [references/visual-and-layout.md](references/visual-and-layout.md) | Styling, tokens, dark mode, typography, responsive/mobile transforms, tables, a11y, motion, or visual polish |
| [references/effect-ui-patterns.md](references/effect-ui-patterns.md) | Writing or refactoring Effect UI `.ts` code, TEA state, `Command`/`Subscription`, forms, or tests |
| [references/resilience-and-states.md](references/resilience-and-states.md) | Wiring async queries, mutations, errors, high-stakes flows (payments/signatures), destructive actions, or multi-scope screens |
| [references/standalone-cdn-prototype.md](references/standalone-cdn-prototype.md) | Building a single-file HTML/CDN interactive preview |

## Compose the view

- Check existing shared UI first. Fix shared issues at their source when in scope. Use the project's verified installation command only when a missing dependency is needed and installation is in scope.
- Use a pure `h` helper for display, an owned `effect/ui/kit` wrapper for control behavior and `Html.component` for local state, commands, subscriptions or isolated failure handling. Use slots for parent regions or headless behavior for parent-owned markup. Never combine both in one component.
- Let screens coordinate data, permissions, mutations and routing. Shared UI can depend on theme and formatting helpers. It must never import screens. Keep single-use arrangements local until another use shares the responsibility.
- Parents own placement and gaps. Children own internal spacing. Expose typed sizes, variants and named slots for repeated variations. Avoid screen-specific booleans and arbitrary color overrides.

## Hard invariants

- **Effect UI & TEA:** No JSX (chained `h` builders only). No direct `fetch`, `setTimeout`, `localStorage`, `document.querySelector`, or module-level `let` in UI/update; route effects via injected `Layer`-backed `Command`/`Subscription` and focus via `Html.ref` + `HtmlCommand`. Props down, `$.emit` events up (zero `Got*` wrappers or `Noop` messages). Attach `.key(...)` to every mapped or conditionally swapped child.
- **Model & pending state:** `Schema.Option` (zero `NullOr`/optional fields in `Model`), `Schema.Redacted` for secrets, one `UiSchema.TaggedEnum` for exclusive overlays/modes, `$.evolve`, `Match.tagsExhaustive`, and `h.isRunning(Cmd)` (zero `isLoading`/`isOpen` booleans).
- **Theme.** Use the project's semantic roles for shared colors, typography and layering. Keep raw theme values in the active stylesheet. Identify account roles and scope with persistent text or structure. Keep supported light and dark modes under user control.
- **A11y & semantics:** Native `<button>` and `<a href>` only (zero clickable `div`/`span`). Delegate ARIA, roving `tabindex`, focus traps, LIFO `Escape`, and focus restore to `effect/ui/kit`. Preserve focus on loading actions (`disabled: true`, `focusableWhenDisabled: true`, `aria-busy="true"`).

## Verify the result

Run before marking UI work complete:

1. **Static checks.** Run `node "{{UI_CRAFT_DIR}}/scripts/audit-ui.mjs" "{{CHANGED_UI_PATH}}"` when available. Substitute the skill directory and one or more changed UI paths. The script checks JS, TS and HTML with pattern matching. It skips CSS. If `filesScanned` is zero, check the paths or review the files manually. Exit 1 signals findings to review and exit 2 signals a command or file error. Verify import direction, shared formatters and theme usage against the project.
2. **Type and behavior tests.** For TypeScript projects, run the project's type check and applicable `Story`, `Scene` or `HtmlPlay` tests for state transitions, errors and concurrent commands.
3. **Visual comparison.** Render at the reference width and state. Compare each assigned property against its source and check retained elements against the existing product. Start with reading order, column edges, line breaks, density and media crops where applicable. Verify a second size and a case absent from the reference.
4. **Usability.** Check narrow and wide layouts, supported modes, text zoom at 200%, keyboard navigation, focus restoration and rendered contrast. Try empty, sparse, dense and long content where applicable. Report what you could not verify.
