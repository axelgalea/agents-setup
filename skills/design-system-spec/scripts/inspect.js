((selectors) => {
  const list = Array.isArray(selectors) ? selectors : []
  const canvas = document.createElement("canvas")
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext("2d", { willReadFrequently: true })

  const round2 = (n) => Math.round(n * 100) / 100
  const isSet = (v, def = "none") => Boolean(v && v !== def)
  const hasLayer = (v) =>
    typeof v === "string" && v !== "" && v.split(",").some((p) => p.trim() !== "none")
  const unknown = (reason) => ({ status: "unknown", ratio: null, reason })

  const parseColor = (raw) => {
    if (!ctx || typeof raw !== "string" || !raw) return null
    ctx.fillStyle = "#010203"
    ctx.fillStyle = raw
    const first = ctx.fillStyle
    ctx.fillStyle = "#fefdfc"
    ctx.fillStyle = raw
    if (first !== ctx.fillStyle) return null
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillRect(0, 0, 1, 1)
    return [...ctx.getImageData(0, 0, 1, 1).data]
  }

  const lin = (c) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)

  const isCanvasBody = (node) => {
    if (node !== document.body || !document.documentElement) return false
    const hs = getComputedStyle(document.documentElement)
    const hb = !hasLayer(hs.backgroundImage) && parseColor(hs.backgroundColor)
    return Boolean(hb && hb[3] === 0)
  }

  const contains = (o, i) =>
    o.left - 0.5 <= i.left && o.top - 0.5 <= i.top && o.right + 0.5 >= i.right && o.bottom + 0.5 >= i.bottom

  const measureContrast = (el, cs, elRect) => {
    if (!ctx) return unknown("canvas-unavailable")
    if (cs.display === "none" || cs.visibility !== "visible") return unknown("not-visible")
    if (cs.backgroundClip === "text" || cs.webkitBackgroundClip === "text") {
      return unknown("background-clip-text")
    }

    const fg = parseColor(cs.color)
    if (!fg) return unknown("unresolved-foreground")
    if (cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color) {
      const fill = parseColor(cs.webkitTextFillColor)
      if (!fill || fill.some((v, i) => v !== fg[i])) return unknown("unsupported-text-fill")
    }
    if (fg[3] < 255) return unknown("non-opaque-foreground")

    let bg = null
    let backgroundSource = null
    for (let node = el; node; node = node.parentElement || node.getRootNode?.()?.host || null) {
      const s = node === el ? cs : getComputedStyle(node)
      if (s.display === "none") return unknown("not-visible")
      if (parseFloat(s.opacity) < 1) return unknown("opacity")
      if (isSet(s.mixBlendMode, "normal")) return unknown("mix-blend-mode")
      if (isSet(s.filter)) return unknown("filter")
      if (hasLayer(s.maskImage) || hasLayer(s.webkitMaskImage)) return unknown("mask")
      if (bg) continue

      if (isSet(s.backdropFilter) || isSet(s.webkitBackdropFilter)) return unknown("backdrop-filter")
      if (hasLayer(s.backgroundImage)) return unknown("background-image")

      const parsedBg = parseColor(s.backgroundColor)
      if (!parsedBg) return unknown("unresolved-background")

      if (parsedBg[3] === 255) {
        const rootBack = node === el || node === document.documentElement || isCanvasBody(node)
        if (!rootBack && !contains(node.getBoundingClientRect(), elRect)) {
          return unknown("uncontained-background")
        }
        bg = parsedBg
        backgroundSource = node === el ? "self" : "ancestor"
      } else if (parsedBg[3] > 0) {
        return unknown("non-opaque-background")
      } else if (["fixed", "absolute", "sticky"].includes(s.position)) {
        return unknown("positioned-transparent")
      }
    }

    if (!bg) return unknown("transparent-background")
    const l1 = lum(fg)
    const l2 = lum(bg)
    const rawRatio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
    return {
      status: "ok",
      ratio: Math.floor(rawRatio * 100) / 100,
      foregroundSrgb: `rgb(${fg[0]}, ${fg[1]}, ${fg[2]})`,
      backgroundSrgb: `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`,
      backgroundSource
    }
  }

  const inspectOne = (selector) => {
    if (typeof selector !== "string" || !selector.trim()) {
      return { selector: String(selector), status: "invalid" }
    }
    let el
    try { el = document.querySelector(selector) } catch { return { selector, status: "invalid" } }
    if (!el) return { selector, status: "missing" }

    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    const isFlex = cs.display.endsWith("flex")
    const isGrid = cs.display.endsWith("grid")
    const opacity = parseFloat(cs.opacity)
    const layout = { display: cs.display, padding: cs.padding, textAlign: cs.textAlign }
    if (isFlex) layout.flexDirection = cs.flexDirection
    if (isFlex || isGrid) {
      Object.assign(layout, { gap: cs.gap, alignItems: cs.alignItems, justifyContent: cs.justifyContent })
    }
    const border = cs.borderWidth === "0px" || cs.borderStyle === "none"
      ? "none"
      : { width: cs.borderWidth, style: cs.borderStyle, color: cs.borderColor }

    return {
      selector,
      status: "ok",
      rect: { x: round2(r.x), y: round2(r.y), width: round2(r.width), height: round2(r.height) },
      typography: {
        fontFamily: cs.fontFamily,
        fontSize: cs.fontSize,
        fontWeight: cs.fontWeight,
        lineHeight: cs.lineHeight,
        letterSpacing: cs.letterSpacing
      },
      colors: {
        foreground: cs.color,
        background: cs.backgroundColor,
        opacity: Number.isFinite(opacity) ? opacity : 1
      },
      surface: { border, radius: cs.borderRadius, shadow: cs.boxShadow },
      layout,
      contrast: measureContrast(el, cs, r)
    }
  }

  return {
    viewport: {
      width: window.innerWidth,
      height: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio || 1
    },
    elements: list.map(inspectOne)
  }
})
