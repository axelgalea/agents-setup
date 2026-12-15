---
name: ui-craft
description: Design, build, and polish production Effect UI interfaces. Use when working on UI/UX.
---

# UI Craft (Effect UI)

## 0. Pre-Code Lock

Inspect existing tokens, `src/ui`, and 1–2 sibling screens before coding. Never invent parallel tokens, duplicate primitives, or mix icon sets. Lock one archetype per surface and never blend them:

- **App / Workflow:** Calm neutral (`>=90%` chrome), 1 accent, compact scannable, instant (`<=100ms`).
- **Dashboard / Data:** Strict grid, `tabular-nums`, right-aligned numbers, color = signal only.
- **Marketing / Editorial:** Deliberate whitespace, 1 focal point/fold, expressive display type.

## 1. Component Reuse & Effect-UI Architecture

- **Reuse ladder:** Existing `src/ui` component -> install missing `effectcn` primitive via `ui:add` -> compose `effect/ui/kit` headless parts -> pure helper `(h, ...)` -> hand-build `Html.component` only if none fits (1-line comment why).
- **Fix at the source:** Fix sizing, contrast, focus, or tap-target bugs inside `src/ui`—never patch at call sites.
- **View helper vs. child component:** Use pure `(h, ...)` helpers for stateless presentation. Promote to a child `Html.component` only for local state, `Command`s, `Subscription`s, lazy loading, or isolated failure boundaries. Communicate via props down and `onEmit` events up (no `Got*` message wrappers, no `Noop` messages).
- **Keys & generic children:** Attach `.key(...)` to every mapped item and conditionally swapped child. Always type children generically so requirements never leak `unknown`:

```ts
// Right: preserves child requirements; fluid and margin-free
const Panel = <M, C extends View.Children<M>>(h: Html.H<M>, children: C) =>
  h.div.class("w-full min-w-0 rounded-lg border border-border bg-surface p-4").children(children)
```

- **Slots & boundaries:** Use `effect/ui/kit` part builders (`parts.root(...)`) and bounded `variant`/`size` unions—zero boolean prop soup (`isCompact`, `noBorder`, `hasFooter`). Parents own `gap`; reusable primitives ship zero outer `margin` and stay fluid (`w-full min-w-0`). Extract markup at >=2 uses and repeated class bundles at >=3 uses.

## 2. Visual Hierarchy, Color & Typography

- **Hierarchy & spacing:** Quiet secondary chrome instead of making primaries louder; differentiate levels with >=2 of weight, contrast, and size. Enforce `innerPadding < siblingGap < sectionGap` on one spacing scale.
- **4 surface tiers:** Canvas -> Surface -> Raised -> Overlay. Separate layers with luminance shifts and whitespace before borders; never nest cards inside cards.
- **Action ladder:** 1 primary CTA per viewport/section (solid -> outline/muted -> ghost). Keep destructive triggers quiet until confirmation. Label buttons `Verb + Object` (`"Delete project"`, `"Save invoice"`—never `"OK"`, `"Submit"`, `"Confirm"`).
- **Color & dark mode:** Semantic tokens only (neutral ramp + 1 accent + status). Use the repo's dark-mode selector and sync `color-scheme`. Express dark elevation via lighter surfaces + `1px` translucent highlights instead of heavy shadows. Tint text/borders toward surface hue on status pills/banners. Meet WCAG AA (`4.5:1` text, `3:1` UI); never encode status by color alone.
- **Typography & icons:** Size in `rem`, max 2–3 weights, tight display (`1.05–1.2`, `text-wrap: balance`), airy body (`1.5–1.6`, `45–75ch`, `text-wrap: pretty`), curly quotes (`“ ”`), em-dash (`—`), real ellipsis (`…`). Drop self-evident labels (dates, emails, currencies). Enforce concentric radii (`r_in = max(0, r_out - padding)`), consistent SVG stroke weight, `currentColor`, and `aria-hidden="true"` next to text. Keep copy and `Intl` formatting in views/formatters, never domain packages.

## 3. Containers, Responsive Layout & Tables

- **Lightest kit container wins:** Inline edit -> `Popover` -> `Sheet`/`Drawer` -> `Dialog` -> Typed Route. Never stack modals (swap `Dialog` body via its tagged enum) and never hardcode URLs a typed route can print.
- **Mobile (`390px`):** Transform—don't squish (wide tables -> stacked rows or pinned-first-column scroll; sidebars -> `Sheet`/bottom nav; master/detail -> stacked views/routes).
- **Layout invariants:** `scrollWidth <= clientWidth` (no global `overflow-x: hidden`); `min-h-dvh` (not `100vh`); `min-w-0` on flex/grid children; `@container` for portable widgets; explicit `aspect-ratio` + `object-cover` + fallbacks (zero CLS); `ScrollArea` / `scrollbar-gutter: stable`; `overscroll-behavior: contain` on overlays; `env(safe-area-inset-*)` + `VirtualKeyboard` on mobile fixed bars; logical CSS properties (`ms`/`me`/`ps`/`pe`) + `DirectionProvider` when RTL applies.
- **Data-dense views:** Left-align text/pills, right-align numbers with `tabular-nums`, `whitespace-nowrap` on dates/pills, right-align row actions, sticky `thead`, accessible reveal on truncated cells, removable filter chips + `"Clear filters"`, `VirtualList`/`VirtualGrid` for large sets, URL-synced filters/sort/tab/pagination. Handle 4 shapes: empty, sparse, dense, and extreme unbroken strings.

## 4. TEA State, Async & Forms

- **Model & messages:**
  - Use `Schema.Option` (no `NullOr`/optional fields in `Model`), `Schema.Redacted` for secrets, one `UiSchema.TaggedEnum` for mutually exclusive overlays/modes, and `h.isRunning(Cmd)` for pending states (zero `isLoading`/`isOpen` booleans).
  - Use `$.evolve` (no object spreads), `Match.tagsExhaustive` (no `switch` on `_tag`), `Msg.*()` constructors, distinct past-tense tags (no payload kind flags), and exact `name` matching the export.
  - Define `Command`s beside their component; yield injected Effect services/Layers (zero raw `fetch`/`localStorage` or module-level `let`). Drive timers/listeners via `subscriptions`.
  - Derive computed values from props/queries instead of mirroring rows in `Model`. Use semantic z-index inside `isolation: isolate` (zero `z-[9999]`).
- **Async (`AsyncResult.builder` + `Array.match`):**
  - `Initial`: geometry-matched `Skeleton`; retain previous `Success` data during refetches; delay standalone `Spinner` `150–250ms`.
  - `Failure`: match typed errors to human copy + retry (inline near trigger for mutations, top `role="alert"` for page/form; never leak codes, stacks, `undefined`, or `NaN`).
  - `Empty`: distinguish no records yet vs. zero filter matches (`"Clear filters"`); omit CTA if the page header already has it.
  - Pending controls: bind `disabled: h.isRunning(Cmd)` on kit `Button`, lock dimensions to prevent jitter, show busy verb (`"Saving…"`), and block duplicate submits or accidental dismiss. Use optimistic updates + rollback for frequent reversible toggles.
- **Forms & destructive actions:**
  - Use kit `Form`, `Field`, `Fieldset`, and `Validation.make(..., { mode: "onBlur" })` with the repo's touched-blur helper (zero errors on mount; never raw `Validation.blur` on untouched fields).
  - Native `<form>`, explicit `<label>`, `type="button"` on non-submits, single-column default, `autocomplete`/`inputmode`, `>=16px` mobile inputs, `Html.ref` + `HtmlCommand` for focus (no `document.querySelector`).
  - Execute trivial/reversible edits directly with undo. Reserve confirmation `Dialog`s for irreversible, high-impact actions—state exact impact and label the confirm button with the destructive verb (`"Delete 14 invoices"`). Guard dirty overlays from backdrop-click loss.

## 5. Accessibility, Input & Motion

- Native `<button>` and `<a href>` only (zero clickable `div`/`span`); set `rel="noopener"` on `target="_blank"`. Delegate ARIA, roving `tabindex`, focus traps, LIFO `Escape`, and focus restore to `effect/ui/kit`.
- `>=44×44px` touch targets (`>=8px` gap), `touch-action: manipulation`, clear `:focus-visible`, `aria-label` on icon-only controls, `aria-live="polite"` on dynamic counts/toasts, zero hover-only actions, `@media (hover: hover)` on decorative hovers.
- **Motion:** `0–100ms` toggles/tabs/selection, `120–180ms` popovers/menus, `180–240ms` sheets/dialogs. Animate `transform`/`opacity` only, keep interruptible, honor `prefers-reduced-motion`.

## 6. Anti-Slop Kill List

Never ship: default purple/indigo SaaS gradients, neon glows, fake glassmorphism, hero banners inside app screens, unrequested eyebrow pills, badge confetti, emojis as UI icons, 3-card icon-in-circle grids, fake `01/02/03` numbering, nested cards, borders on every element, generic CTAs (`"Submit"`/`"OK"`/`"Click here"`), placeholders as labels, `"N/A"`/`"None"` filler (use `—` or omit), duplicate empty-state CTAs, or stacked modals.
