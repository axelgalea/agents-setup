# Visual decisions and layout

## Honor the reference

Use the user's reference and the product's design guide to decide the composition. Treat the examples below as defaults for unresolved choices. If the reference uses bright color, unusual alignment, overlapping imagery or a single uninterrupted list, preserve the purpose of that choice.

- Start with the relative widths, main alignment lines and content visible before scrolling. Compare the rendered silhouette before adjusting decorative details.
- Use differences in scale, weight, spacing and tone to signal importance. Preserve deliberate quiet areas. Keep gaps inside a group smaller than the distance to the next group unless the reference uses another grouping cue.
- Keep raw theme values in the existing theme source. Prefer semantic roles for shared decisions. Add a component-specific value only when it must change independently. Keep stacking order explicit through named levels such as `dropdown`, `overlay`, `modal` and `toast`.
- Give each decision a clear primary action when one exists. For read-only views, let the content lead. Use a specific label such as "Save invoice" or "Delete project".
- Keep the theme selector, Tailwind's `dark` variant and `color-scheme` in sync. Check normal text at 4.5:1, large text and essential non-text cues at 3:1 against their actual backgrounds. Use text, shape or an icon to reinforce status.

## Typography, images and icons

- Check the rendered face and line breaks. When substituting fonts, match width, x-height and contrast. Prefer `rem` for scalable text. For long-form reading without a reference, try a measure of 45 to 75 characters and a line height around 1.5.
- Share `Intl` formatters, status mappings and domain terms across views. Keep labels that disambiguate dates, units or actions.
- Match image aspect ratio, subject position and treatment. Reserve space while images load. Decide which part of the image can be cropped on smaller screens.
- Use a consistent icon family and stroke weight, `currentColor` and `aria-hidden="true"` for decorative icons beside a visible label.

## Containers and responsive layout

Resize until the first collision. Decide what has to stay visible for the task. For example, keep the amount column in a reconciliation table and move secondary actions into a menu before reducing the text size.

- Change the navigation when it competes with content. A sidebar can collapse to a rail or a menu. A list and detail panel can become two views with a clear way back.
- Keep short edits near the item. Use a sheet or dialog when the task needs more space or focus. Avoid stacked dialogs. Use typed routes for destinations.
- Use `min-h-dvh` for full-height layouts and `min-w-0` for flexible children. Consider container queries for components that appear in several widths.
- Check for unintended page overflow. Wide tables can scroll inside a labeled region. Never hide clipped content with a global overflow rule.
- Keep scrollbars stable and contain overscroll in drawers. Account for safe areas, the software keyboard and writing direction. Test at 200% text zoom.

## Data views and tables

- Align comparable amounts to the right with tabular digits. Keep headers aligned with values. Give keyboard and touch users access to any truncated text.
- Keep headers visible in long tables. For large datasets, check whether `VirtualList` or `VirtualGrid` would help.
- Make active filters visible and easy to clear. Preserve shareable filters, sort, tabs and pagination in the URL when appropriate.
- Try empty, sparse and dense data as well as long identifiers, emails or URLs.

## Accessibility, input and motion

- Use buttons for actions and links for destinations. Set `rel="noopener"` on links that open a new tab.
- Give icon buttons an accessible name. Use `aria-live="polite"` for feedback users would otherwise miss. Avoid announcing every intermediate change.
- Aim for touch targets of at least 44 by 44 CSS px. A small icon can sit inside a larger button. Keep neighboring targets separate and focus outlines visible.
- Make every action available without hover. Test keyboard navigation, Escape and focus restoration in menus and dialogs.
- Match motion observed in the product. For a still reference, give selection immediate feedback and use short, interruptible transitions where they clarify a change. Respect `prefers-reduced-motion`.

## Final visual review

Remove decorative elements that have no role in the reference or the task. Check especially repeated card frames, gradients, separators, status pills, introductory banners and duplicate actions. Preserve persistent form labels. Distinguish missing data from a real zero or an empty result.
