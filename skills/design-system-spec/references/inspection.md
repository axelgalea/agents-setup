# Measuring a rendered reference

Use this when an authorized page is open and the browser can evaluate a JavaScript function. For an image, use the [screenshot guidance](reading-a-reference.md) instead. Never send a private reference to an external service for measurement.

1. Inspect the page visually first. Choose a few elements that explain its layout: the content container, a heading, a body line, one repeated item and a control are useful candidates. For a foreground measurement, choose the element directly styling the text.
2. Inspect the DOM for selectors that match those elements. Use simple structural selectors without personal data. Verify which element each selector matches.
3. Read [inspect.js](../scripts/inspect.js) from this skill. Pass the function expression to the browser's page evaluation tool with one argument, an array such as `["main", "main h1", "article p", "nav a"]`. If the tool accepts only a single expression, append the array in parentheses directly after the function expression. Run it in the rendered page.
4. Compare the first matching element for each selector with the screenshot. Recheck the selector if the element is missing, hidden or ambiguous. After fonts settle, measure the same roles at another width or state when available.
5. Keep the few measurements that explain a decision. For instance, compare the left edges of an image caption and heading, or divide the sidebar width by the container width. Use CSS pixels for page geometry. Account for viewport scale, cropping and scroll position when comparing against an image.

## Interpret the result

`viewport` gives the CSS width, height and device pixel ratio. `elements` follows the input order. Each record has a `status` of `ok`, `missing` or `invalid`. For a match, compare `rect`, `typography`, `colors`, `surface` and `layout`. A font family list may include faces the browser never loaded.

For example, a column measures 240 px inside a 1200 px container. It could be fixed at 240 px or take one fifth of the width. Measure again at 1000 px. A 200 px result supports the proportional rule across those two widths. With a single sample, leave the resizing rule open or propose one.

`contrast.ratio` estimates text contrast in sRGB for a solid foreground and background. `contrast.status` of `ok` means the helper calculated a ratio. Compare it with the applicable [threshold](review.md). An `unknown` result has a reason and needs separate inspection. Check overlays, images, gradients, overlapping siblings and borderline values visually and with a suitable contrast tool. Do not infer control contrast, focus behavior or overall accessibility from a text sample.

If evaluation is unavailable, use the browser's style inspector or compare the rendered images. Label estimates and leave unobservable details open.
