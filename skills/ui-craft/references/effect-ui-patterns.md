# Effect UI v4.2+ Architecture, Forms & Testing Patterns

## 1. TEA & TypeScript Invariants (`strict` + `exactOptionalPropertyTypes`)

- **Model:** Use `Schema.Option` (no `NullOr` or optional fields in `Model`), `Schema.Redacted` for secrets, and a single `UiSchema.TaggedEnum` for mutually exclusive overlays/modes. Never store `isLoading`/`isOpen` booleans; derive loading from `h.isRunning(Cmd)` and compute derived lists from props/queries instead of mirroring rows.
- **Messages & Update:** Use `Msg.*()` constructors, distinct past-tense tags (`ClickedSave`, `SucceededSave` with no payload kind flags, no `Got*` wrappers, no `Noop`), `$.evolve` (zero object spreads), `Match.tagsExhaustive` (zero `switch` on `_tag`), and component `name` matching the exported symbol.
- **Effects & Refs:** Define `Command`s beside their component; yield injected Effect services/`Layer`s (zero raw `fetch`/`localStorage` or module-level `let`). Drive timers/listeners via `subscriptions`. Manage focus via `Html.ref` + `HtmlCommand` (zero `document.querySelector`).
- **Optional TS props:** Always include explicit `| undefined` on optional option properties (`readonly class?: string | undefined`).
- **Keys & generic children:** Attach `.key(...)` to every mapped item and conditionally swapped child (and whenever a prop change must reset child `Model`). Always type children generically (`C extends View.Children<M>`) so Effect requirements never widen to `unknown`.

## 2. L1 — Stateless View Helper

Fluid, margin-free, preserves child requirements:

```ts
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { cn } from "#lib/cn"

export const Panel = <M, C extends View.Children<M>>(
  h: Html.H<M>,
  children: C,
  options: { readonly class?: string | undefined } = {}
) =>
  h.section
    .class(cn("w-full min-w-0 rounded-lg border border-border bg-card p-4 text-card-foreground", options.class))
    .children(children)
```

## 3. L2 — Styled `effect/ui/kit` Wrapper (`effectcn` Pattern)

Export `...Variants`, type parts with `Component.Headless.Parts<typeof Kit>`, expose `options.element` for single-node kit composition, and style states with `data-*` selectors (`data-[checked]`, `data-[disabled]`, `data-[loading]`, `data-[starting-style]`, `data-[ending-style]`):

```ts
import type { Component } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { Checkbox } from "effect/ui/kit"
import { cn } from "#lib/cn"

export type CheckboxParts = Component.Headless.Parts<typeof Checkbox>

export const checkboxVariants = (className?: string | undefined) =>
  cn(
    "inline-grid size-4 shrink-0 place-items-center rounded-xs border border-input bg-background",
    "data-[checked]:border-brand data-[checked]:bg-brand text-brand-foreground",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
    "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
    className
  )

export const CheckboxRoot = (
  h: Html.H,
  checkbox: CheckboxParts,
  options: { readonly class?: string | undefined } = {}
) => checkbox.root(h.button.class(checkboxVariants(options.class)))
```

## 4. L3 — Stateful `Html.component` with `Command` & Focus-Preserving Pending State

```ts
import { Effect, Schema } from "effect"
import { Command, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Button } from "effect/ui/kit"

const Model = Schema.Struct({ savedCount: Schema.Number })

const Message = UiSchema.TaggedEnum({
  ClickedSave: {},
  SucceededSave: {}
})

const SaveAction = Command.make("SaveAction", {}, () =>
  Effect.sleep("500 millis").pipe(Effect.as(Message.SucceededSave()))
)

export const SavePanel = Html.component({
  name: "SavePanel",
  model: Model,
  message: Message
}).make({
  init: () => ({ savedCount: 0 }),
  update: {
    ClickedSave: ($) => $.run(SaveAction.make()),
    SucceededSave: ($) => $.evolve({ savedCount: (n) => n + 1 })
  },
  view: (h, model) => {
    const saving = h.isRunning(SaveAction)
    return h.div.class("flex items-center gap-3").children(
      h.span.class("text-xs text-muted-foreground tabular-nums").children(`Saved: ${model.savedCount}`),
      h.child(Button, {
        disabled: saving,
        focusableWhenDisabled: true,
        onPress: Message.ClickedSave(),
        view: (parts) =>
          parts.root(
            h.button
              .class("min-w-28 rounded-md bg-brand px-3 py-2 text-sm font-medium text-brand-foreground")
              .attr("aria-busy", saving ? "true" : undefined)
              .children(saving ? "Saving…" : "Save changes")
          )
      }).key("save-btn")
    )
  }
})
```

## 5. L4 — Slots vs. Custom Headless

- Use **`slots`** when the component owns the structural frame and the parent injects regions (slot updates patch only the slot without re-running child `view`).
- Use **`headless`** when the component owns state/keyboard/ARIA behavior and the parent owns markup.
- **Hard ban:** NEVER combine `slots` and `headless` in the same component.
- **Re-render isolation:** A headless component's `view` closure runs on every parent render; wrap it in a small dedicated wrapper when the parent updates on every keystroke.

## 6. Forms & Validation

- Use kit `Form`, `Field`, `Fieldset`, and `Validation.make(..., { mode: "onBlur" })` paired with the repo's touched-blur helper (zero errors on initial mount; never call raw `Validation.blur` on untouched fields).
- Submit reveals all validation errors and focuses the first invalid control via `Html.ref` + `HtmlCommand`.
- Native `<form>`, explicit `<label>` above inputs, `type="button"` on non-submit buttons, single-column layout by default, proper `autocomplete` and `inputmode`, and `>=16px` font size on mobile inputs to prevent iOS auto-zoom.
- Preserve user draft on submission failure; guard dirty forms/overlays against accidental backdrop-click or route dismissal; lock duplicate submits with `h.isRunning(SubmitCmd)`.

## 7. Deterministic Testing (`Story`, `Scene`, `HtmlPlay`)

- **`Story.make(Component, props)` + `TestClock`:** Verify pure `Model + Message + Command` transitions without DOM overhead. Use `Story.explore` to detect concurrent command races.
- **`Scene.make(Component, props, { slots })`:** Verify slot-based structural components.
- **`HtmlPlay`:** Run end-to-end user interaction flows (clicks, typing, keyboard nav, ARIA state) against in-memory `Layer`s without a headless browser.
