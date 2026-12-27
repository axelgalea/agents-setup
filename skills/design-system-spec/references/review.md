# Comparing an implementation with its reference

## Match the conditions

State what each source governs before comparing images. If a dashboard supplied type and density and a poster supplied color, compare just those properties with each source. Use the existing product as the baseline for the layout and controls the user chose to keep.

Pick a view that exercises the distinctive decisions. Match viewport, zoom, theme, content length, scroll position and interaction state where possible. Wait for fonts, images and layout to settle. Capture the source and result at the same scale. Separate known differences in content or assets from styling defects.

If the user wants an audit, inspect the requested scope without modifying the project. Record which pages, regions and states you actually examined. If either side cannot render, identify the available evidence and limit the verdict to it.

## Compare in order

1. **Reading order.** Compare at thumbnail size. What draws attention first and second? Check large empty areas, occupied width, media prominence and the number of visible items. A grid mismatch will affect everything inside it.
2. **Alignment and type.** Compare a few fixed landmarks such as a title start, text baseline, column boundary and last visible row. Check line breaks, type width and weight. Use [browser inspection](inspection.md) on equivalent elements when available.
3. **Grouping and depth.** Compare internal insets with neighboring gaps. Check whether repeated sections rely on whitespace, rules, changes in tone or shadows. Look for extra containers and missing exceptions.
4. **Color and art direction.** Check the distribution of accents as well as their values. Compare crops, subject placement, texture, stroke weight and the treatment of empty media slots.
5. **Behavior.** Follow a representative keyboard and pointer path. Check focus, selection, loading and feedback where relevant. Verify that tighter spacing preserves usable target areas and readable labels. A changed state should preserve context and actions should remain available without hover.

If the user requested fixes, address the largest cause first and compare again at the same size. A correct font can fix apparent errors in spacing, line wrapping and row height together.

## Test a different case

Try a second screen or an uncaptured state. Use a realistic stress case such as a long translated label, a sparse list, an absent image or a narrow window. Check that the distinctive relationships still hold. Allow changes that serve the new task, and document them as adaptations.

On the web, check reflow at 320 CSS px where applicable, 200% text resize, keyboard order, visible unobscured focus and reduced motion. Verify contrast against the actual adjacent surfaces in each supported mode:

- Normal text needs at least 4.5:1. Large text needs 3:1 at 24 CSS px regular or about 18.67 CSS px bold.
- Essential visual boundaries, state cues and author-defined focus indicators need 3:1 against adjacent colors where required. Check the edge that communicates the state.
- Use a computed ratio only for a known pair. Inspect text over images, gradients, translucent layers and overlays in the rendered result. Report unresolved pairs as unchecked.

If the source is illegible, document the source treatment and the smallest accessible adjustment. Preserve the hierarchy. For example, darken secondary text while retaining its lighter weight and smaller size. A theme check alone cannot establish accessibility.

## Report the result

Use four short blocks:

1. **Scope inspected:** pages, viewports, modes and states actually checked, plus any requested scope you could not render.
2. **Assigned baselines:** which source governs each property and what stayed on the existing product baseline.
3. **Findings (ordered by impact):** lead with the difference that most affects recognition or use. For each material finding, give the source and target location, observed difference, consequence, smallest correction and how to verify it. Include measured values only when the two scales are comparable.
4. **Unverified:** checks skipped or blocked (for example, missing live render or `unknown` contrast ratios).

Example: "At 1280 px the source shows eight entries and the target shows five. The target wraps the date onto a second line in every row. Give the date column enough width for the longest date, then check row count and title wrapping again."

Separate intentional adaptations from defects. Skip arbitrary similarity scores and claims about untested views.
