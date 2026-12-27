# Applying a design to a project

Use this when the user asks to implement the theme or wants exact mapping to an existing stack. A guide can describe a proposed change without applying it.

## Find what controls the result

Trace the rendered example back to the stylesheet or platform theme it actually uses. Check import order, presets, overrides, fonts, active mode and component defaults. Look for an existing token build before editing a generated file. Inspect one component that uses each role you plan to change.

For each visual mismatch, decide where the change belongs:

| Mismatch | Change |
| --- | --- |
| Every page uses the wrong background | Change the existing semantic background and check its foreground pairs. |
| A theme switch changes the canvas but leaves controls behind | Align the selector used by variables, component variants and the theme switch. |
| Only the feature image needs a different crop | Keep the crop in that composition. |
| Body text wraps differently throughout the app | Verify the loaded font, width, weight and line metrics before changing the grid. |
| One shared control has the wrong inset everywhere | Fix the control once. Expose a variant only for a distinct use case. |
| The new treatment applies to a single section | Scope the override to that section and check any overlays rendered elsewhere. |

## Web

- Use the existing theme entry and naming. In a new web project, a single imported theme stylesheet is sufficient. Keep raw values there and refer to roles such as page, text, action, selection and focus in components.
- Reuse a role when its meaning and future changes match. Two uses of blue may need separate roles if one indicates a link and the other marks selected rows. Add a component-specific token only when that component needs independent control.
- For Tailwind v4, map semantic variables through `@theme inline` when utilities should follow local variable overrides. Keep the project's shadcn or effectcn names where present. Check that a representative utility actually compiles.
- For a manual theme switch, make Tailwind's `dark` variant use the same class or attribute as the variables. Check both directions with the operating system set to the opposite preference. Set `color-scheme` consistently for native controls.
- Keep the modes the product requires. If only one is pictured, identify any additional mode as a proposal. Preserve contrast hierarchy across modes, including hover, selected, disabled and focus treatments. Show roles and account context through persistent text or structure.
- Preserve existing customizations. Avoid a second root theme, duplicate imports, automatic component installs and wholesale stylesheet replacement. If the theme source is uncertain, report the ambiguity and give a scoped change proposal.

## Other targets

For native applications, use the platform's typography, dynamic sizing, semantic colors and focus conventions. Translate proportions and visual weight into the platform's units. A web breakpoint or CSS pixel value has no direct authority over a native control.

For several products, share the smallest set of decisions that truly change together. A shared stylesheet may cover several websites. When a design tool and native clients need structured exchange, use the existing pipeline and test a representative value and mode in each consumer. Keep platform-specific adjustments local.

## Check the change

Use the project's existing build and tests. Confirm that the intended stylesheet loads, that the font actually renders and that computed values change where expected. Check a second consumer for unintended changes. Follow [review.md](review.md) for the visual comparison. Report the files changed and any checks that could not run.
