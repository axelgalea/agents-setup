import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath, pathToFileURL } from "node:url"

const HELPER = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "design-system-inspect.js"), "utf8").trim()
const SANDBOX_RE = /sandbox\/linux|credentials\.cc|CLONE_NEWUSER|Function not implemented|Operation not permitted/i

const UNKNOWN = [
  [".root-trans", "transparent-background"], [".op-self", "opacity"], [".op-child", "opacity"],
  [".grad", "background-image"], [".bg-url", "background-image"], [".semi-bg", "non-opaque-background"],
  [".semi-fg", "non-opaque-foreground"], [".blend", "mix-blend-mode"], [".filt", "filter"],
  [".bfilt", "backdrop-filter"], [".masked", "mask"], [".fixed-trans", "positioned-transparent"],
  [".over-child", "uncontained-background"], [".clip-txt", "background-clip-text"],
  [".sib-over", "overlapping-element"], [".offscreen", "offscreen"]
]

const SELECTORS = [
  ".card", ".anc", ".b-bot", ".multi", ".sub45", ".oklch", ".p3", ".grid-box", ".thumb",
  ...UNKNOWN.map(([s]) => s),
  ".missing", "[invalid==", "   ", ".leak", ".leak-link", ".leak-input"
]

const findChrome = () => {
  for (const bin of [
    process.env.CHROME, "chromium", "chromium-browser", "google-chrome", "google-chrome-stable",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium"
  ].filter(Boolean)) {
    if (bin.startsWith("/") && fs.existsSync(bin)) return bin
    try { return execFileSync("which", [bin], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() } catch {}
  }
  return null
}

const FIXTURE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>LEAK_CANARY_TITLE</title><style>
*{box-sizing:border-box}html,body{margin:0;background:transparent;font-family:Arial,sans-serif}
.surf{background:#fff;padding:16px}
.card{display:flex;flex-direction:column;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:16px 20px;margin:8px 0;max-width:400px;width:320px;color:#111827;background:#f9fafb;border:2px solid #d1d5db;border-radius:12px;box-shadow:0 2px 6px rgba(0,0,0,.12);outline:2px solid #111827;font:600 16px/24px Arial,sans-serif;letter-spacing:.5px;text-transform:uppercase;font-variant-numeric:tabular-nums;text-align:left}
.wrap{background:transparent;padding:4px}.anc{color:#000;background:transparent}
.b-bot{border-bottom:1px solid #374151;color:#111;background:#fff}
.multi{color:#000;background:#fff;font-size:15px}.multi.b{font-size:30px}
.sub45{color:rgb(118,119,118);background:#fff}
.oklch{color:oklch(0.98 0.01 250);background:oklch(0.32 0.08 260)}
.p3{color:color(display-p3 0.05 0.05 0.05);background:color(display-p3 0.96 0.96 0.94)}
.grid-box{display:grid;grid-template-columns:120px 1fr;gap:8px 16px;overflow:hidden;color:#111;background:#fff}
.thumb{width:72px;height:48px;object-fit:cover;display:block}
.sib-wrap{position:relative;background:#fff;height:40px}
.sib-bg{position:absolute;inset:0;background:#111}
.sib-over{position:relative;z-index:1;color:#111;background:transparent;height:40px}
.offscreen{position:absolute;top:2400px;left:0;color:#111;background:#fff;height:20px}
.root-trans{color:#111;background:transparent}.op-self{color:#000;background:#fff;opacity:.7}
.op-wrap{opacity:.8}.op-child{color:#000;background:#fff}
.grad{color:#fff;background:#111;background-image:linear-gradient(90deg,#111,#444)}
.bg-url{color:#111;background:#fff;background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' id='LEAK_CANARY_BGURL'/>")}
.semi-bg{color:#000;background:rgba(255,255,255,.5)}.semi-fg{color:rgba(0,0,0,.8);background:#fff}
.blend{color:#000;background:#fff;mix-blend-mode:multiply}.filt{color:#000;background:#fff;filter:blur(1px)}
.bfilt{color:#000;background:transparent;backdrop-filter:blur(4px)}
.masked{color:#000;background:#fff;-webkit-mask-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' id='LEAK_CANARY_MASKURL'/>");mask-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' id='LEAK_CANARY_MASKURL'/>")}
.fixed-trans{position:fixed;top:4px;right:4px;color:#000;background:transparent}
.over-host{background:#fff;width:100px;height:20px;padding-top:1px}.over-child{color:#000;background:transparent;margin-top:40px;height:20px}
.clip-txt{color:#000;background:#fff;background-image:linear-gradient(90deg,#111,#999);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.leak{display:grid;gap:8px 16px;color:#111;background:#fff}
</style></head><body>
<div class="root-trans">root</div>
<main class="surf">
  <section class="card" data-secret="LEAK_CANARY_ATTR" title="LEAK_CANARY_TITLE">LEAK_CANARY_TEXT<div class="wrap"><span class="anc">anc</span></div></section>
  <div class="b-bot">b</div><div class="multi">1</div><div class="multi b">2</div><div class="sub45">s</div>
  <div class="oklch">o</div><div class="p3">p</div>
  <div class="grid-box"><span>a</span><span>b</span></div>
  <img class="thumb" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt="LEAK_CANARY_ALT">
  <div class="sib-wrap"><div class="sib-bg"></div><div class="sib-over">over sibling</div></div>
  <div class="offscreen">below fold</div>
  <div class="op-self">o</div><div class="op-wrap"><div class="op-child">c</div></div>
  <div class="grad">g</div><div class="bg-url">u</div><div class="semi-bg">s</div><div class="semi-fg">f</div>
  <div class="blend">b</div><div class="filt">f</div><div class="bfilt">bf</div><div class="masked">m</div>
  <div class="fixed-trans">ft</div><div class="over-host"><div class="over-child">ov</div></div><div class="clip-txt">ct</div>
  <div class="leak" data-secret="LEAK_CANARY_ATTR" aria-label="LEAK_CANARY_ARIA">
    <a class="leak-link" href="https://example.invalid/LEAK_CANARY_HREF">LEAK_CANARY_TEXT</a>
    <input class="leak-input" value="LEAK_CANARY_INPUT">
  </div>
</main>
<script>
const inspect = ${HELPER};
const snap = () => ({ html: document.documentElement.outerHTML, nodes: document.querySelectorAll("*").length, canvases: document.querySelectorAll("canvas").length });
const before = snap(), result = inspect(${JSON.stringify(SELECTORS)}), after = snap();
const pre = document.createElement("pre");
pre.id = "inspect-payload";
pre.textContent = encodeURIComponent(JSON.stringify({ result, before, after }));
document.body.appendChild(pre);
</script></body></html>`

test("design-system-inspect.js is a single parenthesized JS function expression", () => {
  assert.ok(HELPER.startsWith("(") && HELPER.endsWith(")"))
  const fn = new Function(`return ${HELPER}`)()
  assert.equal(typeof fn, "function")
  assert.equal(fn.length, 1)
})

test("design-system-inspect.js headless Chromium fixture suite", (t) => {
  const chromeBin = findChrome()
  if (!chromeBin) return t.skip("Chromium binary not found in PATH or CHROME")

  const tmpDir = fs.mkdtempSync(path.join(fs.existsSync("/tmp/opencode") ? "/tmp/opencode" : os.tmpdir(), "ds-inspect-"))
  const fixturePath = path.join(tmpDir, "fixture.html")
  const [profileDir, homeDir, cfgDir, cacheDir] = ["profile", "home", "cfg", "cache"].map((d) => path.join(tmpDir, d))
  let run
  try {
    for (const dir of [profileDir, homeDir, cfgDir, cacheDir]) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(fixturePath, FIXTURE, "utf8")
    run = spawnSync(chromeBin, [
      "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-crash-reporter",
      `--user-data-dir=${profileDir}`, "--window-size=1280,1400", "--force-device-scale-factor=2", "--dump-dom",
      pathToFileURL(fixturePath).href
    ], { encoding: "utf8", timeout: 15000, env: { ...process.env, HOME: homeDir, XDG_CONFIG_HOME: cfgDir, XDG_CACHE_HOME: cacheDir } })
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }

  if (run.error?.code === "ENOENT") return t.skip(`Chromium binary unavailable: ${chromeBin}`)
  if (run.status !== 0) {
    const stderr = (run.stderr || "").trim()
    if (SANDBOX_RE.test(stderr)) return t.skip(`Headless Chromium blocked by platform sandbox: ${stderr.split(/\r?\n/)[0]}`)
    assert.fail(`Chromium failed (status=${run.status}, signal=${run.signal}): ${stderr}`)
  }

  const match = (run.stdout || "").match(/<pre id="inspect-payload">([^<]+)<\/pre>/)
  assert.ok(match, "missing #inspect-payload in dumped DOM")
  const { result, before, after } = JSON.parse(decodeURIComponent(match[1]))
  const bySel = new Map(result.elements.map((el) => [el.selector, el]))

  assert.ok(result.viewport.width > 0 && result.viewport.height > 0 && result.viewport.devicePixelRatio === 2)
  assert.equal(result.viewport.scrollX, 0)
  assert.equal(result.viewport.scrollY, 0)
  assert.ok(Array.isArray(result.loadedFonts))
  assert.equal(result.elements.length, SELECTORS.length)

  const card = bySel.get(".card")
  assert.equal(card.status, "ok")
  assert.equal(card.matchCount, 1)
  assert.equal(card.sampleRects, undefined)
  assert.equal(card.rect.width, 320)
  assert.deepEqual(card.typography, {
    fontFamily: "Arial, sans-serif", fontSize: "16px", fontWeight: "600", lineHeight: "24px",
    letterSpacing: "0.5px", textTransform: "uppercase", fontVariantNumeric: "tabular-nums"
  })
  assert.deepEqual(card.surface.border, { width: "2px", style: "solid", color: "rgb(209, 213, 219)" })
  assert.equal(card.surface.outline, "2px solid rgb(17, 24, 39)")
  assert.ok(card.surface.radius === "12px" && card.surface.shadow !== "none")
  assert.deepEqual(card.layout, {
    display: "flex", padding: "16px 20px", margin: "8px 0px", textAlign: "left",
    maxWidth: "400px", flexDirection: "column", flexWrap: "wrap",
    gap: "12px", alignItems: "center", justifyContent: "space-between"
  })
  assert.ok(card.contrast.status === "ok" && card.contrast.backgroundSource === "self" && card.contrast.ratio > 15)
  assert.equal("pass" in card.contrast || "aa" in card.contrast, false)

  assert.equal(bySel.get(".anc").contrast.backgroundSource, "ancestor")
  assert.equal(bySel.get(".anc").contrast.backgroundSrgb, "rgb(249, 250, 251)")
  assert.ok(bySel.get(".b-bot").surface.border.width === "0px 0px 1px" && bySel.get(".b-bot").surface.border.style === "none none solid")

  const multi = bySel.get(".multi")
  assert.equal(multi.matchCount, 2)
  assert.equal(multi.sampleRects.length, 2)
  assert.equal(multi.typography.fontSize, "15px")

  const grid = bySel.get(".grid-box")
  assert.equal(grid.layout.overflow, "hidden")
  assert.match(grid.layout.gridTemplateColumns, /^120px /)

  assert.equal(bySel.get(".thumb").layout.objectFit, "cover")
  assert.equal(bySel.get(".sub45").contrast.ratio, 4.49)

  for (const [sel, min] of [[".oklch", 10], [".p3", 15]]) {
    const { contrast } = bySel.get(sel)
    assert.ok(contrast.status === "ok" && contrast.ratio > min)
    assert.match(contrast.foregroundSrgb, /^rgb\(\d+, \d+, \d+\)$/)
    assert.match(contrast.backgroundSrgb, /^rgb\(\d+, \d+, \d+\)$/)
  }

  for (const [sel, reason] of UNKNOWN) assert.deepEqual(bySel.get(sel).contrast, { status: "unknown", ratio: null, reason })
  assert.deepEqual(bySel.get(".missing"), { selector: ".missing", status: "missing" })
  assert.deepEqual(bySel.get("[invalid=="), { selector: "[invalid==", status: "invalid" })
  assert.deepEqual(bySel.get("   "), { selector: "   ", status: "invalid" })

  for (const sel of [".card", ".bg-url", ".masked", ".leak", ".leak-link", ".leak-input"]) assert.equal(bySel.get(sel).status, "ok")
  const serialized = JSON.stringify(result)
  for (const bad of ["LEAK_CANARY", "example.invalid", "data:image", "data-secret", "<svg", "<div"]) {
    assert.equal(serialized.includes(bad), false, `leaked ${bad}`)
  }
  assert.ok(before.nodes > 20 && before.canvases === 0)
  assert.deepEqual(after, before)
})
