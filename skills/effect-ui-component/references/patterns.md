# Effect UI reference patterns

## Level 2 wrapper (`effect/ui/kit` + `effectcn`, TypeScript)

```ts
import type { Component } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { Checkbox } from "effect/ui/kit"
import { cn } from "#lib/cn"

export type CheckboxParts = Component.Headless.Parts<typeof Checkbox>

export const CheckboxRoot = (
  h: Html.H,
  checkbox: CheckboxParts,
  options: { readonly class?: string | undefined } = {}
) =>
  checkbox.root(
    h.button.class(
      cn(
        "inline-grid size-4 shrink-0 place-items-center rounded-xs border border-input bg-background",
        "data-[checked]:border-brand data-[checked]:bg-brand text-brand-foreground",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        options.class
      )
    )
  )
```

## Level 3 stateful component (`Html.component` + `Command` + `h.isRunning`)

```ts
import { Effect, Schema } from "effect"
import { Command, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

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
      h.span.class("text-xs text-muted-foreground").children(`Saved: ${model.savedCount}`),
      h.button
        .attr("aria-busy", saving ? "true" : undefined)
        .on("click", Message.ClickedSave())
        .children(saving ? "Saving..." : "Save")
    )
  }
})
```

## Standalone HTML CDN prototype boilerplate (`esm.sh` + Tailwind CSS v4)

Pin the latest stable release. Run `npm view effect version` to find it, and replace the version in the boilerplate if it is older. Always pin all `effect` subpaths to the exact same version, pass `(Component, props, container)` to `BrowserHost.mount`, and execute the returned `Layer` via `Layer.launch(...).pipe(Effect.runFork)`. Calling `BrowserHost.mount(...)` directly without `Layer.launch` + `Effect.runFork` produces a blank page.

```html
<!doctype html>
<html lang="en" data-mode="light">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{{Prototype Title}}</title>
    <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
    <style type="text/tailwindcss">
      :root {
        --background: #f8fafc;
        --foreground: #0f172a;
        --card: #ffffff;
        --card-foreground: #0f172a;
        --muted: #f1f5f9;
        --muted-foreground: #64748b;
        --border: #e2e8f0;
        --input: #cbd5e1;
        --brand: #0f172a;
        --brand-foreground: #ffffff;
        --brand-soft: #e2e8f0;
        --brand-wash: #f1f5f9;
        --destructive: #dc2626;
      }

      @theme inline {
        --color-background: var(--background);
        --color-foreground: var(--foreground);
        --color-card: var(--card);
        --color-card-foreground: var(--card-foreground);
        --color-muted: var(--muted);
        --color-muted-foreground: var(--muted-foreground);
        --color-border: var(--border);
        --color-input: var(--input);
        --color-brand: var(--brand);
        --color-brand-foreground: var(--brand-foreground);
        --color-brand-soft: var(--brand-soft);
        --color-brand-wash: var(--brand-wash);
        --color-destructive: var(--destructive);
      }
    </style>
    <script type="importmap">
      {
        "imports": {
          "effect": "https://esm.sh/effect@4.2.1",
          "effect/ui": "https://esm.sh/effect@4.2.1/ui",
          "effect/ui/html": "https://esm.sh/effect@4.2.1/ui/html",
          "effect/ui/kit": "https://esm.sh/effect@4.2.1/ui/kit",
          "tailwind-merge": "https://esm.sh/tailwind-merge@3.3.1"
        }
      }
    </script>
  </head>
  <body class="min-h-screen bg-background text-foreground antialiased">
    <div id="app"></div>
    <script>
      const showBootError = (err) => {
        const root = document.getElementById("app")
        if (!root || root.childElementCount > 0) return
        root.innerHTML =
          '<pre style="margin:24px;padding:16px;border:1px solid #fecaca;background:#fef2f2;color:#991b1b;font:12px/1.5 monospace;white-space:pre-wrap;border-radius:8px;">' +
          "Effect UI mount error:\n" +
          String(err && err.stack ? err.stack : err) +
          "</pre>"
      }
      window.addEventListener("error", (e) => showBootError(e.error || e.message))
      window.addEventListener("unhandledrejection", (e) => showBootError(e.reason))
    </script>
    <script type="module">
      import { Effect, Layer, Schema } from "effect"
      import { UiSchema } from "effect/ui"
      import { BrowserHost, Html } from "effect/ui/html"
      import { twMerge } from "tailwind-merge"

      const cn = (...xs) => twMerge(xs.filter(Boolean).join(" "))

      // Define App component with Html.component(...) and mount:
      // const container = document.getElementById("app")
      // Layer.launch(BrowserHost.mount(App, {}, container)).pipe(Effect.runFork)
    </script>
  </body>
</html>
```
