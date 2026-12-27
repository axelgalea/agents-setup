---
name: design-system-spec
description: 'Use when extracting, adapting or auditing a reusable design system from screenshots, a website, a design file or existing UI. Examples: "turn this reference into a design system", "write DESIGN.md", "audit UI drift". Do not use for a one-off screen, a feature spec or a brand manual.'
---

# Design system from a reference

Give the next designer or agent enough evidence to make a screen the reference never showed. The result should explain what makes this particular design recognizable, what can change and how to check the result.

## Choose the deliverable

| Request | Deliver |
| --- | --- |
| Extract or document | Write one `DESIGN.md`. Describe the source faithfully. Separate recommendations from what the source shows. |
| Adapt to a product | Write `DESIGN.md` for the target. Explain which source decisions carry over, which change and why. |
| Implement the theme | Also load [theme.md](references/theme.md). Edit the project's actual theme within the requested scope. |
| Audit or compare only | Read the source, then follow [review.md](references/review.md) and stop. Report differences and proposed fixes in chat. Keep the project read-only. |

Use the destination the user requested. Otherwise update the product's existing guide or create `.agents/ui/DESIGN.md` in the target project. Preserve unrelated decisions. Return the guide in chat if there is no target project or the session is read-only. A spec request alone never authorizes app edits, installs or a generated preview.

## Read the source

1. Identify the target product, its main task and what the user wants to borrow. Follow explicit instructions such as "only the typography" or "keep our navigation". Inspect the actual attachments, pages or frames before describing them.
2. Load [reading-a-reference.md](references/reading-a-reference.md) for the available source type. If a requested source is inaccessible, name the missing evidence and ask for a usable capture only when it blocks the work. Never infer a site's appearance from its name or page text.
3. For an existing project, check the active theme, available fonts, shared controls and one relevant screen. Distinguish current implementation from the desired direction. If starting without visual references, use the product's task and constraints to propose a direction and label it as a proposal.
4. Assign each reference a job. The current app may define composition while a screenshot supplies type and a poster supplies color. State what stays unchanged. Resolve conflicts using the user's priorities. Ask only if the choice would produce substantially different systems.

## Extract the decisions

Start with the whole frame. Describe where the eye lands, what connects neighboring elements and where the composition deliberately breaks its own pattern. Then inspect details.

- Identify the few choices whose removal would make the reference unrecognizable. Name the visible evidence for each. Include distinctive absences when they matter, such as rows separated only by space.
- Turn consequential observations into reusable rules. Say where each applies and identify any exception you can support. For example, "Align the photos to the outside edge. Keep their captions on the text grid. Only the cover title crosses the margin."
- Distinguish **observed**, **estimated** and **proposed** decisions where you state them. Group items with the same evidence together. Attribute user descriptions to the user. Record exact values when available and usable approximations when necessary.
- Separate recurring design from incidental content, one-off art direction and browser chrome. Preserve intentional irregularities. Avoid imposing a preferred palette, spacing scale, component kit or page structure.
- Resolve at least one design problem absent from the source. Choose a longer title, narrower layout, selected state or new page that tests an important rule. Explain what gives way first.

## Write the guide

Put the most distinctive rules first. Use the sections below where they answer a real question. Load [example.md](references/example.md) for a worked example if the handoff risks becoming vague or too long.

| Section | What the next person needs |
| --- | --- |
| Direction and sources | The user's task, the first thing people should notice and what must survive a redesign. Identify the source of each decision by frame, region or view and state where it applies. |
| Layout and rhythm | Major proportions, alignment lines, margins, spacing relationships, content density and reading order. When space runs out, what changes first and what must remain visible? |
| Type, color and materials | Text roles with usable metrics and fallbacks, functional color pairs, boundaries, shape, depth, artwork, image crops and icon treatment. Explain where each applies. |
| Recurring patterns | For each important pattern, describe its parts, emphasis, dimensions, behavior, variations and misuse. Link existing code or examples when verified. Keep one-off compositions local. |
| Interaction and access | Relevant state changes, keyboard focus, non-color cues, motion and legibility. State any departure needed to make the reference usable. |
| Example and checks | One representative screen or region, a second use case and observable criteria for comparing the result. List consequential unknowns. |

Keep the guide short enough to read before a UI task. Link to real components for their APIs. Cite existing theme tokens by name and use. For missing or changed roles, give working values and identify any proposed replacements. Avoid a second inventory of unchanged values.

## Verify the handoff

Apply the guide to the second use case without inventing a new visual direction. If two incompatible designs still fit the instructions, add the missing constraint. Cut rules that make no difference to either case. For a narrow request, keep both examples within scope. A typography guide could compare a short heading with a long translated one.

When a rendered target exists, follow [review.md](references/review.md) and compare it with the source at matching sizes. For a new project, identify the first screen to build and review before parallel implementation. Leave screen construction to the UI task.

Return the guide path or audit, the decisions that matter most, what you actually verified and any unresolved approximations. A written comparison alone cannot verify rendered fidelity or accessibility.
