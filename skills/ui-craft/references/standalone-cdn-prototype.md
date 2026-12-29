# Standalone HTML CDN Prototype (Effect UI + Tailwind CSS v4)

## 1. Delivery & Host Rules

- Emit a single self-contained `.html` file with zero build step.
- **Interactive visual preview (MANDATORY when available):** Whenever the active host provides an interactive web preview/canvas, render the prototype immediately so the user can inspect it visually alongside the full self-contained `.html` code.
- In CLI/repo hosts without an inline preview canvas, write the `.html` file and remind the user to serve it via a local static server (`npx serve .` or `python3 -m http.server`) if browser `file://` CORS blocks ES modules.
- Read the project's `DESIGN.md` and active CSS when available. Follow the user's reference for the requested visual choices. Use the sample styles below only for choices left open.
- Carry the relevant semantic variables, fonts and mode selector into the prototype. Replace unavailable local imports with permitted assets or suitable font fallbacks.

## 2. JS-Mode Gotchas

- **Plain ESM JS only:** Zero TypeScript type annotations and zero JSX.
- **Single pinned `effect` version:** Every subpath in `<script type="importmap">` (`effect`, `effect/ui`, `effect/ui/html`, `effect/ui/kit`) MUST pin the exact same `effect@X.Y.Z` version on `esm.sh` to avoid duplicate runtime instances. Pin the latest stable release. Run `npm view effect version` to find it, and replace the version in the boilerplate if it is older.
- **Omit `undefined` keys:** Never pass `{ key: undefined }` inside kit option objects in plain JS; conditionally include optional keys or spread `{}` instead.
- **Mount correctly:** `BrowserHost.mount(Component, props, container)` takes `(component, props, container)` (not `(container, component)`) and returns a lazy `Layer`. Calling `BrowserHost.mount(...)` alone leaves `#app` blank. Always import `Effect` and `Layer` from `"effect"` and run `Layer.launch(BrowserHost.mount(App, {}, container)).pipe(Effect.runFork)`. Include a lightweight error fallback on `#app` so CDN, CORS or runtime failures never leave a silent blank screen.
- Map semantic variables with `@theme inline` and use `min-h-dvh` on the body. When adapting the theme, keep the root selector, dark variables, `color-scheme` and `@custom-variant dark` in sync. Confirm that `dark:` utilities change with the selected mode.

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
      @custom-variant dark (&:where([data-mode="dark"], [data-mode="dark"] *));

      :root {
        color-scheme: light;
        --background: oklch(0.985 0.002 247);
        --foreground: oklch(0.18 0.015 260);
        --card: oklch(1 0 0);
        --card-foreground: oklch(0.18 0.015 260);
        --muted: oklch(0.955 0.004 247);
        --muted-foreground: oklch(0.45 0.015 260);
        --border: oklch(0.86 0.008 247);
        --input: oklch(0.86 0.008 247);
        --primary: oklch(0.42 0.14 255);
        --primary-foreground: oklch(0.985 0.002 247);
        --destructive: oklch(0.48 0.19 25);
        --destructive-foreground: oklch(0.985 0.002 247);
      }

      [data-mode="dark"] {
        color-scheme: dark;
        --background: oklch(0.145 0.012 260);
        --foreground: oklch(0.985 0.002 247);
        --card: oklch(0.19 0.014 260);
        --card-foreground: oklch(0.985 0.002 247);
        --muted: oklch(0.24 0.014 260);
        --muted-foreground: oklch(0.73 0.012 250);
        --border: oklch(0.28 0.014 260);
        --input: oklch(0.28 0.014 260);
        --primary: oklch(0.72 0.13 255);
        --primary-foreground: oklch(0.145 0.012 260);
        --destructive: oklch(0.64 0.17 25);
        --destructive-foreground: oklch(0.14 0.02 25);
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
        --color-primary: var(--primary);
        --color-primary-foreground: var(--primary-foreground);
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
                  .class(cn("rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"))
                  .on("click", Message.ClickedIncrement())
                  .children("Add item")
              )
            )
          )
      })

      Effect.runFork(Layer.launch(BrowserHost.mount(App, {}, document.getElementById("app"))))
    </script>
  </body>
</html>
```
