# Worked example

This fictional brief shows how to describe a design precisely with one screenshot. The measurements and visual choices belong to this example. Derive a different set for each project.

**Request.** "Use this desktop theatre programme as the reference for a festival site. We also need a venue page. We have our own photographs."

**Evidence.** The supplied screenshot shows a 1280 CSS pixel viewport. It contains a masthead, a lead performance and a list of later performances. No mobile view, font files or working site are available.

The guide below is the deliverable.

---

# Festival programme

Keep start times easy to compare. Each time sits in the same narrow column, whether the entry has a photograph or just a line of text.

## What identifies this design

In the desktop screenshot, the oversized serif title and stage photograph stand out first. The top of the time aligns with the first line of the title. The photograph ends flush with the right edge of the programme. Thin rules connect entries across the page. There are no individual card backgrounds.

Only the current day and the booking action use red. Keep that distinction. Colored genre labels would compete with the time column.

## Layout and type

Working estimates from the desktop image:

| Role | Decision |
| --- | --- |
| Programme | At 1280 px, leave about 64 px at each side. The time column occupies one sixth of the content width. Titles start about 256 px from the left edge of the viewport. |
| Lead | Give the photo the right half of the content width. Leave a 24 px gutter before it. Align the first title line with the top of the photo. |
| Later performances | Keep the same title start. Allow 16 px above and below each row. Leave roughly three times that space between days. |
| Lead title | High-contrast serif with narrow, upright capitals. Start at 64 px with 62 px line height and slightly tight tracking. |
| Other titles | Same serif at about 30 px with 34 px line height. Use sentence case. |
| Times and details | Plain sans serif at about 15 px with 21 px line height. Use tabular digits for comparable times. |

The exact typefaces are unknown. Try Georgia and a system sans serif as substitutes. At the reference width the lead title has about 360 px between the time column and the photo gutter. Compare where the same title wraps before adjusting the column widths.

## Color and photography

Estimated colors: warm paper `#FAF8F2`, near-black titles `#191917`, secondary text `#554F48`, brick red `#8B2D16`. Use paper behind red actions or paper text on solid red. Use a fine line between entries and square corners throughout.

The lead image is a landscape crop, roughly 3:2, with the performer off center. Choose a rehearsal photograph from the festival's collection with a visible gesture and room around it. Keep the face and hands in frame.

## Applying it elsewhere

Proposed adaptations for cases the screenshot does not show:

- On a venue page, put the venue name in the lead title position and use a wide interior photograph. Put the neighborhood in the narrow column. Resume the usual time column for upcoming performances.
- Let a long title wrap before reducing type size. When fewer than two ordinary words fit beside the image, move the image below the title. When the image is missing, widen the title and keep the time column fixed.
- On narrow phones put the time above the title. Keep day breaks larger than row gaps.
- Underline a linked title on hover. On keyboard focus, add a visible outline clear of the row rule. Use the words "Today" and "Sold out" so color carries no essential information alone.

## First review

Build the programme first. At the supplied width, compare the title start, time alignment, photo crop and number of rows visible before scrolling. Then try a long title, a missing photo and a sold-out performance on a phone. The time and booking state must remain visible without truncating the title. Check focus and text contrast in the rendered page.

Only the screenshot has been reviewed. The type substitutes, color pairs and narrow layout still need a rendered comparison.
