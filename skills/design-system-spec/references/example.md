# Worked example

This fictional brief shows how to adapt an existing product using a visual reference while keeping the guide compact and reusable across agents. The measurements and choices belong to this example. Derive a different set for each project.

**Request.** "Use this desktop editorial programme screenshot for the typography, calm list rhythm and warm palette of our ticket queue app. Keep our existing left sidebar and toolbar controls. We also need a ticket detail drawer."

**Evidence.** One desktop reference screenshot (`1280x800` CSS px, saved at `.agents/ui/refs/programme-1280.png`) showing a masthead, lead item and flat list separated by hairlines. Existing app inspected at `src/styles/theme.css` and `src/ui/QueueRow.tsx`. No mobile reference or font files provided.

The guide below is the deliverable.

---

# Ticket queue visual system

Keep status and timestamp scannable at a glance. Every row aligns its time column to the same vertical grid whether it carries an attachment thumbnail or plain text.

## Direction and sources

| Source | Location / viewport | Governs | Does not govern / replaced |
| --- | --- | --- | --- |
| Reference screenshot | `.agents/ui/refs/programme-1280.png` (`1280x800` desktop, light) | Typography scale, flat hairline list rhythm, warm paper palette, single red accent | Unchanged: sidebar shell, toolbar buttons, form inputs |
| Existing app | `src/styles/theme.css`, `src/ui/QueueRow.tsx` | Navigation shell, control geometry, keyboard shortcuts, existing token names | Replaced: cool gray canvas, boxed card rows |

What must survive a redesign:
- Flat rows separated by `1px` rules on a single warm paper canvas (observed; no nested cards).
- A fixed time column at the left of each row so dates and SLA times align vertically (observed).
- One brick-red accent reserved strictly for urgent items and the primary action; category tags stay neutral (observed).

## Layout and rhythm

- **Page frame (observed, adapted):** Keep the existing `220px` collapsible sidebar (`src/ui/AppShell.tsx`). Inside the main column at `1280px`, leave `48px` horizontal padding (`--space-page-x`) and cap content width at `960px`.
- **Queue list (estimated from reference):** Reserve `120px` for the left time/SLA column with a `24px` gap before the title column. Use `14px` vertical padding inside rows and `36px` above day group headers.
- **When space runs out (proposed):** Keep the time/SLA column and ticket title visible first. Below `720px` main width, move secondary metadata (assignee, tag) to a second line under the title before shrinking type. Below `520px`, stack the time above the title. Never shrink toolbar or row hit targets below `36px` height.

## Roles, tokens and materials

| Role | Token (`src/styles/theme.css`) | Value | Evidence | Use |
| --- | --- | --- | --- | --- |
| Page canvas | `--background` | `#FAF8F2` | Estimated | Main viewport and list background |
| Elevated surface | `--surface` | `#F3EFE6` | Proposed | Detail drawer and popover fill |
| Primary text | `--foreground` | `#191917` | Estimated | Headings, ticket titles, active labels |
| Secondary text | `--muted-foreground` | `#554F48` | Estimated | Timestamps, metadata, inactive tabs |
| Hairline rule | `--border` | `#DFD9CE` | Estimated | `1px` row dividers and section rules |
| Accent / urgent | `--accent` | `#8B2D16` | Estimated | Urgent indicator, primary button fill |
| Accent text | `--accent-foreground` | `#FAF8F2` | Estimated | Text on `--accent` fill |
| Row hover | `--row-hover` | `#F4F0E7` | Proposed | Pointer hover on interactive rows |
| Row selected | `--row-selected` | `#EFE9DC` | Proposed | Selected row fill plus `2px` left `--foreground` bar |
| Focus ring | `--focus-ring` | `#191917` | Proposed | `2px solid` outline (`2px` offset on controls; `-2px` inset on full-width rows) |
| Disabled text | `--disabled-foreground` | `#9A9389` | Proposed | Disabled controls (paired with `not-allowed` cursor) |

- **Typography (estimated, proposed fallbacks):**
  - Page and drawer headings: high-contrast serif with medium width, `32px/36px` (weight `500`), tracking `-0.015em`. Substitute `Newsreader` or `Georgia, serif` until the exact serif face is identified and loaded.
  - Row titles: same serif at `18px/24px` (weight `500`), sentence case.
  - Times, metadata and controls: existing app sans (`Inter, system-ui, sans-serif`) at `14px/20px`, with `font-variant-numeric: tabular-nums` on timestamps and counts.
- **Shape and media:** `2px` radius on buttons and inputs (existing app), `0px` on list rows. Attachment thumbnails use a `3:2` landscape crop (`object-fit: cover`, `72x48px`) aligned flush right.

## Recurring patterns

**Queue row** (`src/ui/QueueRow.tsx`, adapted):
- Parts: `120px` time/SLA cell, title + optional metadata line, optional `72x48px` right-aligned thumbnail.
- Rules: Reserve the time column even when an item has no SLA. Let long titles wrap to two lines before truncating. Keep one `1px` bottom `--border` rule; never wrap rows in card borders.
- States (proposed): Hover shifts background to `--row-hover`. Selected state uses `--row-selected` and a `2px` left `--foreground` bar so selection stays distinct from urgent status and `--accent` remains reserved. Keyboard focus uses `--focus-ring` with `-2px` inset so it clears the row rule without clipping.

**Control coverage:**
- Observed: list rows, section headers, primary accent action.
- Already in code (keep geometry, remap colors): sidebar nav (`AppShell.tsx`), search/filter toolbar (`QueueToolbar.tsx`), form inputs (`Field.tsx`).
- Proposed: row hover/selected/focus states, detail drawer surface (`--surface`), empty/error banners (inline on `--background` with `1px --border`, no drop shadows).
- Out of scope: marketing pages, dark mode (defer until light mode is verified).

## Interaction and access

- Mark urgent tickets with the text label `"Urgent"` alongside `--accent` so status never relies on color alone.
- Preserve existing toolbar button heights (`36px` minimum) and persistent field labels when tightening list spacing.
- Check all non-disabled text/background pairs against 4.5:1 (`#554F48` on `#FAF8F2` and `#F3EFE6`, `#FAF8F2` on `#8B2D16`) in the rendered app. Disabled controls are exempt from WCAG contrast minimums.

## Example and checks

**First view to build:** The main ticket queue at `1280x800` (`src/ui/QueueView.tsx`).
**Second use case (ticket detail drawer, proposed):** Opens at `480px` width on `--surface` with a `1px` left `--border` (no heavy drop shadow). Uses the `32px` serif heading at the top, a `1px --border` under the header, and existing `Field.tsx` inputs below with `16px` vertical gaps. On screens under `720px`, the drawer takes full width with a visible close button.

**Observable checks:**
1. At `1280px`, timestamps align on one vertical edge across rows with and without thumbnails, and no card boxes appear around rows.
2. Only urgent indicators and the primary CTA use `--accent`.
3. Selecting an urgent row shows both `--row-selected` and the `"Urgent"` label clearly, and keyboard focus remains visible without clipping on row rules.
4. At `390px`, timestamps stack above titles and toolbar controls stay usable without horizontal scroll.

**Unresolved unknowns:** Exact reference serif face (fallback `Newsreader`/`Georgia` needs a rendered wrap check), and dark mode palette.
