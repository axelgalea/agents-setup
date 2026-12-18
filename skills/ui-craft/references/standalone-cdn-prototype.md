# Standalone HTML CDN Prototype (Effect UI + Tailwind CSS v4)

## 1. Delivery & Host Rules

- Emit a single self-contained `.html` file with zero build step.
- **Interactive visual preview (MANDATORY when available):** Whenever the active host provides an interactive web preview/canvas, render the prototype immediately so the user can inspect it visually alongside the full self-contained `.html` code.
- In CLI/repo hosts without an inline preview canvas, write the `.html` file and remind the user to serve it via a local static server (`npx serve .` or `python3 -m http.server`) if browser `file://` CORS blocks ES modules.
- If a `design-system.json` handoff is present, inject its `theme.cdnVars.light` and `theme.cdnVars.dark` into `<style type="text/tailwindcss">` instead of using fallback tokens.

## 2. JS-Mode Gotchas

- **Plain ESM JS only:** Zero TypeScript type annotations and zero JSX.
- **Single pinned `effect` version:** Every subpath in `<script type="importmap">` (`effect`, `effect/ui`, `effect/ui/html`, `effect/ui/kit`) MUST pin the exact same `effect@X.Y.Z` version on `esm.sh` to avoid duplicate runtime instances.
- **Omit `undefined` keys:** Never pass `{ key: undefined }` inside kit option objects in plain JS; conditionally include optional keys or spread `{}` instead.
- **Tokens & viewport:** Define `effectcn` semantic tokens in `<style type="text/tailwindcss">` + `@theme inline`, support `data-mode="light"` / `data-mode="dark"` with synced `color-scheme`, and use `min-h-dvh` on `<body>`.

## 3. Runnable Boilerplate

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
        color-scheme: light;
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
        --destructive-foreground: #ffffff;
      }

      [data-mode="dark"] {
        color-scheme: dark;
        --background: #0b1120;
        --foreground: #f8fafc;
        --card: #111827;
        --card-foreground: #f8fafc;
        --muted: #1e293b;
        --muted-foreground: #94a3b8;
        --border: #1f2937;
        --input: #334155;
        --brand: #f8fafc;
        --brand-foreground: #0f172a;
        --brand-soft: #1e293b;
        --brand-wash: #111827;
        --destructive: #ef4444;
        --destructive-foreground: #ffffff;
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
        --color-destructive-foreground: var(--destructive-foreground);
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
  <body class="min-h-dvh bg-background text-foreground antialiased">
    <div id="app"></div>
    <script type="module">
      import { Schema } from "effect"
      import { UiSchema } from "effect/ui"
      import { BrowserHost, Html } from "effect/ui/html"
      import { twMerge } from "tailwind-merge"

      const cn = (...xs) => twMerge(xs.filter(Boolean).join(" "))

      const Model = Schema.Struct({ count: Schema.Number })
      const Message = UiSchema.TaggedEnum({ ClickedIncrement: {} })

      const App = Html.component({
        name: "App",
        model: Model,
        message: Message
      }).make({
        init: () => ({ count: 0 }),
        update: {
          ClickedIncrement: ($) => $.evolve({ count: (n) => n + 1 })
        },
        view: (h, model) =>
          h.main.class("mx-auto max-w-2xl p-6").children(
            h.section.class("rounded-lg border border-border bg-card p-6 text-card-foreground").children(
              h.h1.class("text-lg font-semibold text-balance").children("{{Prototype Title}}"),
              h.div.class("mt-4 flex items-center gap-3").children(
                h.span.class("text-sm text-muted-foreground tabular-nums").children(`Count: ${model.count}`),
                h.button
                  .attr("type", "button")
                  .class(cn("rounded-md bg-brand px-3 py-2 text-sm font-medium text-brand-foreground"))
                  .on("click", Message.ClickedIncrement())
                  .children("Add item")
              )
            )
          )
      })

      BrowserHost.mount(document.getElementById("app"), App)
    </script>
  </body>
</html>
```
