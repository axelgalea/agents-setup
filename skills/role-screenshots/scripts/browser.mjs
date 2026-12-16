#!/usr/bin/env node
// Headless Chromium driven over the Chrome DevTools Protocol. No dependencies: Node 22+ and a
// Chromium or Chrome binary. The browser keeps running between calls, so the agent can change
// state with other tools (Effect UI DevTools `dispatch`) and capture it here.
//
//   browser.mjs start <url> [WxH]            launch at <url>, default 1440x900
//   browser.mjs goto <path-or-url>           navigate and wait for load
//   browser.mjs post <path> [json]           fetch POST from the page, with its cookies
//   browser.mjs shot <module> <role> <state> [trigger]
//                                            save the viewport as the next <module>_<role>_NN.png
//   browser.mjs record <png> <module> <role> <state> [trigger]
//                                            same, from a PNG another tool saved
//   browser.mjs reset <module>               delete <module>_*.png and its index
//   browser.mjs stop                         close the browser
//
// Env: SHOTS_DIR (default ./tmp/screenshots), CDP_PORT (default 9333), CHROME (binary path).
import { spawn, execFileSync } from "node:child_process"
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, appendFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const port = Number(process.env.CDP_PORT ?? 9333)
const dir = process.env.SHOTS_DIR ?? "tmp/screenshots"
const [command, ...args] = process.argv.slice(2)

const fail = (message) => {
  console.error(message)
  process.exit(1)
}

const findChrome = () => {
  const candidates = [
    process.env.CHROME,
    "chromium",
    "chromium-browser",
    "google-chrome",
    "google-chrome-stable",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ].filter(Boolean)
  for (const candidate of candidates) {
    if (candidate.startsWith("/") && existsSync(candidate)) return candidate
    try {
      return execFileSync("which", [candidate], { encoding: "utf8" }).trim()
    } catch {}
  }
  fail("No Chromium or Chrome found. Set CHROME to its path.")
}

const page = async () => {
  const targets = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => fail(`No browser on port ${port}. Run: browser.mjs start <url>`))
  const target = targets.find((t) => t.type === "page") ?? fail("The browser has no page.")
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = reject
  })
  let id = 0
  const pending = new Map()
  const listeners = new Set()
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (message.id !== undefined) {
      const { resolve, reject } = pending.get(message.id)
      pending.delete(message.id)
      message.error ? reject(new Error(message.error.message)) : resolve(message.result)
    } else for (const listener of listeners) listener(message)
  }
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params }))
    })
  const event = (method, timeout = 15000) =>
    new Promise((resolve) => {
      const listener = (message) => {
        if (message.method === method) {
          listeners.delete(listener)
          resolve(true)
        }
      }
      listeners.add(listener)
      setTimeout(() => resolve(false), timeout)
    })
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) fail(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  return { send, event, evaluate, close: () => socket.close() }
}

// `start` saves the size and profile here. Headless Chromium keeps windows at least 500px wide,
// so `shot` emulates the saved size.
const stateFile = join(tmpdir(), `role-screenshots-${port}.json`)
const readState = () =>
  existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : { width: 1440, height: 900 }
const hideDevTools =
  "[data-effect-ui-devtools],[data-effect-ui-devtools-highlight]{visibility:hidden!important}"

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

const nextFile = (module, role) => {
  mkdirSync(dir, { recursive: true })
  const pattern = new RegExp(`^${escapeRegex(module)}_(?:.+_)?(\\d+)\\.png$`)
  const numbers = readdirSync(dir).flatMap((f) => (pattern.exec(f) ? [Number(pattern.exec(f)[1])] : []))
  const number = String(Math.max(0, ...numbers) + 1).padStart(2, "0")
  return { number, file: join(dir, `${module}_${role}_${number}.png`) }
}

const index = (module, number, file, role, state, trigger = "") => {
  const path = join(dir, `${module}_index.md`)
  if (!existsSync(path)) writeFileSync(path, "| # | Role | State | Trigger | File |\n| --- | --- | --- | --- | --- |\n")
  appendFileSync(path, `| ${number} | ${role} | ${state} | ${trigger} | ${file} |\n`)
  console.log(file)
}

switch (command) {
  case "start": {
    const [url, size = "1440x900"] = args
    if (!url) fail("Usage: browser.mjs start <url> [WxH]")
    const profile = mkdtempSync(join(tmpdir(), "role-screenshots-"))
    spawn(findChrome(), [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      `--window-size=${size.replace("x", ",")}`,
      "--hide-scrollbars",
      "--no-first-run",
      url,
    ], { detached: true, stdio: "ignore" }).unref()
    const [width, height] = size.split("x").map(Number)
    writeFileSync(stateFile, JSON.stringify({ width, height, profile }))
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 200))
      if (await fetch(`http://127.0.0.1:${port}/json/version`).then(() => true, () => false)) {
        console.log(`Started on port ${port} at ${url} (${size}).`)
        process.exit(0)
      }
    }
    fail("Chromium did not start.")
  }
  case "goto": {
    const p = await page()
    await p.send("Page.enable")
    const origin = await p.evaluate("location.origin")
    const loaded = p.event("Page.loadEventFired")
    await p.send("Page.navigate", { url: new URL(args[0], origin).href })
    await loaded
    console.log(await p.evaluate("location.href"))
    p.close()
    break
  }
  case "post": {
    const [path, body = "{}"] = args
    const p = await page()
    const status = await p.evaluate(
      `fetch(${JSON.stringify(path)}, { method: "POST", headers: { "content-type": "application/json" }, body: ${JSON.stringify(body)} }).then(async (r) => r.status + " " + (await r.text()).slice(0, 300))`,
    )
    console.log(status)
    p.close()
    break
  }
  case "shot": {
    const [module, role, state, trigger] = args
    if (!state) fail("Usage: browser.mjs shot <module> <role> <state> [trigger]")
    const p = await page()
    const { width, height } = readState()
    await p.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 })
    await p.evaluate(
      `(() => { const s = document.createElement("style"); s.id = "role-screenshots"; s.textContent = ${JSON.stringify(hideDevTools)}; document.head.append(s) })()`,
    )
    await p.evaluate("document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))")
    const { data } = await p.send("Page.captureScreenshot", { format: "png" })
    await p.evaluate(`document.getElementById("role-screenshots")?.remove()`)
    const { number, file } = nextFile(module, role)
    writeFileSync(file, Buffer.from(data, "base64"))
    index(module, number, file, role, state, trigger)
    p.close()
    break
  }
  case "record": {
    const [source, module, role, state, trigger] = args
    if (!state) fail("Usage: browser.mjs record <png> <module> <role> <state> [trigger]")
    const { number, file } = nextFile(module, role)
    copyFileSync(source, file)
    index(module, number, file, role, state, trigger)
    break
  }
  case "reset": {
    if (!args[0]) fail("Usage: browser.mjs reset <module>")
    if (existsSync(dir)) {
      for (const f of readdirSync(dir)) if (f.startsWith(`${args[0]}_`)) rmSync(join(dir, f))
    }
    break
  }
  case "stop": {
    const version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json(), () => undefined)
    if (version) {
      const socket = new WebSocket(version.webSocketDebuggerUrl)
      await new Promise((r) => (socket.onopen = r))
      socket.send(JSON.stringify({ id: 1, method: "Browser.close" }))
      await new Promise((r) => setTimeout(r, 500))
    }
    const { profile } = readState()
    if (profile) rmSync(profile, { recursive: true, force: true })
    rmSync(stateFile, { force: true })
    console.log("Stopped.")
    process.exit(0)
  }
  default:
    fail("Commands: start, goto, post, shot, record, reset, stop")
}
