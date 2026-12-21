# Visual Craft, Layout, Tables, Accessibility & Motion

## 1. Visual Hierarchy, 3-Tier Tokens & Dark Mode

- **Hierarchy & spacing:** Quiet secondary chrome instead of making primaries louder; differentiate levels with `>=2` of weight, contrast, and size. Enforce `innerPadding < siblingGap < sectionGap` on a single spacing scale.
- **3-tier token discipline:**
  - `Tier 1 (ref.*)`: Raw palette, type, spacing, radii, curves; never referenced directly in `L1-L4`.
  - `Tier 2 (sys.*)`: Semantic tokens remapped by theme/mode (`canvas`/`background`, `surface`/`card`, `raised`, `overlay`, `muted`, `border`, `input`, `brand`/`primary`, `destructive`, `success`, `warning` with paired foregrounds).
  - `Tier 3 (comp.*)`: Structural contracts (row min-height, header height, hit-target min, density presets).
- **4 surface tiers:** `Canvas -> Surface -> Raised -> Overlay`. Separate layers with luminance shifts and whitespace before borders; never nest cards inside cards.
- **Closed layering ladder:** Use semantic tokens inside `isolation: isolate` (`base`, `sticky`, `dropdown`, `overlay`, `modal`, `toast`); zero arbitrary `z-[9999]` or stray `z-50`.
- **Action ladder:** Max 1 primary CTA per viewport/section (`solid -> outline/muted -> ghost`). Keep destructive triggers quiet until confirmation. Label actions `Verb + Object` (`"Delete project"`, `"Save invoice"`, never `"OK"`, `"Submit"`, `"Confirm"`).
- **Dark mode & contrast:** Use the repo's dark-mode selector (`data-mode="dark"` / `.dark`) and sync `color-scheme`. Express dark elevation via lighter surfaces + `1px` translucent highlights instead of heavy shadows. Tint text/borders toward surface hue on status pills/banners. Meet WCAG AA (`4.5:1` text, `3:1` UI controls); never encode status by color alone.

## 2. Typography, Copy & Iconography

- Size in `rem`, max 2-3 weights.
- Tight display (`line-height: 1.05-1.2`, `text-wrap: balance`); airy body (`line-height: 1.5-1.6`, `45-75ch`, `text-wrap: pretty`).
- Use real typographic punctuation in user-facing UI copy: curly quotes (`“ ”`), em-dash (`—`), and real ellipsis (`…`).
- Drop self-evident labels (dates, emails, currencies). Keep all `Intl` formatting, status-to-tone maps, and canonical domain copy in `L0b` formatters/glossary; never duplicate inline in `L4` or put UI copy inside domain packages.
- **Geometry & icons:** Enforce concentric radii (`r_in = max(0, r_out - padding)`), one icon family with consistent stroke weight, `currentColor`, and `aria-hidden="true"` when paired with visible text.

## 3. Containers, Window Classes & Responsive Layout

- **Lightest kit container wins:** `Inline edit -> Popover -> Sheet/Drawer -> Dialog -> Typed Route`. Never stack modals (swap `Dialog` body via a single tagged enum) and never hardcode URLs a typed route can print.
- **Window classes:**
  - `Compact (<=640px / 390px baseline)`: Bottom nav or `Sheet` for navigation; bottom sheet for overlays; transform layouts (wide tables -> stacked rows or pinned-first-column scroll; master/detail -> stacked views/routes); never squish.
  - `Medium (~768px)`: Nav rail or collapsible sidebar; centered `Dialog` or side `Sheet`.
  - `Expanded (>=1280px)`: Persistent sidebar/menubar; side `Sheet`/inspector; desktop keyboard shortcuts when applicable.
- **Layout invariants:**
  - `scrollWidth <= clientWidth` (never hide overflow bugs with global `overflow-x: hidden`).
  - `min-h-dvh` (never `100vh` or `min-h-screen`).
  - `min-w-0` on flex/grid children containing truncating text or scrollable regions.
  - `@container` queries on portable widgets.
  - Explicit `aspect-ratio` + `object-cover` + image fallbacks (zero CLS).
  - `ScrollArea` or `scrollbar-gutter: stable` to prevent layout shift.
  - `overscroll-behavior: contain` on overlays and drawers.
  - `env(safe-area-inset-*)` + `VirtualKeyboard` awareness on mobile fixed bars.
  - Logical CSS properties (`ms`/`me`/`ps`/`pe`) + `DirectionProvider` when RTL applies.
  - Tolerate `200%` text zoom without clipped controls or overlapping text.

## 4. Data-Dense Views & Tables

- Left-align text and pills; right-align numbers with `tabular-nums`; `whitespace-nowrap` on dates/pills; right-align row actions.
- Sticky `thead`; accessible reveal (tooltip/popover/expand) on truncated cells.
- Removable filter chips + explicit `"Clear filters"` action.
- Use `VirtualList` / `VirtualGrid` for large datasets.
- Persist filters, sort, active tab, and pagination in the URL (Web) or window session (Desktop).
- Verify all **4 data shapes**: empty, sparse (1-2 rows), dense (full viewport + scroll), and extreme unbroken strings (long IDs, emails, URLs).

## 5. Accessibility, Input & Motion

- Native `<button>` and `<a href>` only; set `rel="noopener"` on `target="_blank"`.
- Delegate ARIA roles, roving `tabindex`, focus traps, LIFO `Escape`, and focus restoration to `effect/ui/kit`.
- Hit targets: `>=44x44px` (`>=8px` gap) for touch/hybrid; `>=32px` minimum for pointer-only desktop toolbars.
- Add `touch-action: manipulation` on interactive controls; preserve clear `:focus-visible` outlines.
- `aria-label` on icon-only buttons; `aria-live="polite"` on dynamic counts, filter totals, and toasts.
- Zero hover-only actions; gate decorative hover styles behind `@media (hover: hover)`.
- **Motion:** `0-100ms` toggles/tabs/selection; `120-180ms` popovers/menus; `180-240ms` sheets/dialogs. Animate `transform`/`opacity` only, keep transitions interruptible, and honor `prefers-reduced-motion`.

## 6. Anti-Slop Kill List

Never ship:

- Default purple/indigo SaaS gradients, neon glows, or fake glassmorphism
- Hero banners inside authenticated app screens
- Unrequested eyebrow pills, badge confetti, or emojis as UI icons
- 3-card icon-in-circle grids or fake `01/02/03` decorative numbering
- Nested cards or borders on every element
- Generic CTAs (`"Submit"`, `"OK"`, `"Confirm"`, `"Click here"`)
- Placeholders used as `<label>` replacements
- `"N/A"` / `"None"` table filler (use `—` or omit)
- Duplicate empty-state CTAs when the page header already exposes the primary CTA
- Stacked modals
