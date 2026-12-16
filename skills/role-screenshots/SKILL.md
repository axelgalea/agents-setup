---
name: role-screenshots
description: Use when asked to screenshot a route or module across user roles, UI states, or both ("screenshot Fondos for every role", "capture every state of Oficios"). Do not use for single ad-hoc screenshots, authoring E2E/visual-regression tests, or running mutating/destructive flows unless explicitly requested.
---

## Config

- Run commands from repo root. Never install Playwright, Puppeteer, or other browser packages.
- **Endpoints:** App `http://localhost:5173` (confirm the dev command from repo scripts or README; fondos uses `nub run dev`). DevTools MCP `effect-ui` at `http://127.0.0.1:4774/mcp` (`dispatch` enabled).
- **Index helper:** Set `B="node <skill_dir>/scripts/browser.mjs"` (default `.agents/skills/role-screenshots/scripts/browser.mjs`) for `reset`, `record`, and `stop`.
- **Roles:** Discover the role set from the repo before capture; never hardcode names.
  - Search the domain role schema and seed/fixture users:
    - `rg -n "Role\\s*=|Schema\\.Literals|role:" packages apps --glob '*.ts'`
    - `rg -n "role|assignment" --glob '*seed*' --glob '*fixture*'`
    - `rg -n "canImpersonate|isAdministrator|impersonat" packages apps --glob '*.ts'`
  - Baseline is the impersonation-capable admin role found by those searches (for example `administrator`). Order the remaining roles as the schema or seed lists them.
  - If the repo declares no role list, derive the roles from the impersonation user list and use the current signed-in role as baseline.
- **Viewports:** `390x844` only. Add `1440x900` only if requested; suffix desktop `<state>` with `(desktop)` and reset to `390x844` before the next role.
- **Impersonation UI:** Locate the admin control that lists users and switches identity (seeded apps often name its component `SuperadminTools`). Bind its instance name, user-list path, and switch/exit messages from the repo or `list_instances`:
  - Role check: `get_state` `path: ["props", "currentUser", "role"]`.
  - User list: open panel (`dispatch ToggledPanel`) -> wait -> `get_state` `path: ["queries", "users", 2, "users"]`.
  - Switch / exit: `dispatch RequestedImpersonation {userId}` / `dispatch RequestedStopImpersonation` (both reload `/`).

## Backends (First Available)

Reuse an authenticated session; never type credentials into forms. If a login page appears, pause and ask the user to sign in.

1. **Preview-browser MCP (`preview_*`):**
   - `preview_open {url, open: true}` -> keep `tabId`.
   - `preview_resize {mode: "freeform", width, height}` | `preview_evaluate` | `preview_snapshot {tabId, save: true}` -> `$B record <screenshotPath> <module> <role> "<state>" "<trigger>"`.
   - Close the tab with the preview tool's close action.
   - On `"The browser is not producing screenshot frames"`, ask the user to bring the browser viewport on screen and retry.
2. **General browser MCP (if declared):** Adopt an authenticated `localhost:5173` tab; map navigate, evaluate, screenshot-to-file, and `$B record`.
3. **Fallback script:** `$B` from Config.
   - `$B start http://localhost:5173/ 390x844` (empty profile: ask user for credentials JSON -> `$B post /auth/sign-in '<json>'`).
   - `$B goto <route>` | `$B shot <module> <role> "<state>" "<trigger>"` | `$B stop`.

## Per-Load Rules

Run after **every** navigation, reload, or impersonation switch:

1. **Bind session:** Call `list_sessions`; select newest `connected: true` session distinct from prior `session` ID (poll briefly after reload if unchanged). Pass as `session` to all `effect-ui` calls, then `wait {since: 0}`.
2. **Hide overlay:** Inject via backend evaluate (skip if `browser.mjs` hides it natively):

   `document.head.append(Object.assign(document.createElement("style"),{textContent:"[data-effect-ui-devtools]{visibility:hidden!important}"}))`

## Steps

1. **Check DevTools and discover roles:** Call `list_sessions`. Resolve the baseline admin role from the impersonation policy and the full role list from the domain schema and seeds. If `effect-ui` is unavailable, capture only the currently signed-in role's mount state (impersonation requires `effect-ui`), note the limitation, and skip to Step 6.
2. **Init:** Strip leading `/` from `<route>`. Run `$B reset <module>`. Open `http://localhost:5173/<route>`, resize to `390x844`, apply Per-Load Rules.
3. **Verify baseline:** Locate the impersonation panel via `list_instances`; read `props.currentUser.role`.
   - If login screen renders, pause for user sign-in, then re-apply Per-Load Rules.
   - If the role is not the baseline admin role (stale impersonation), `dispatch RequestedStopImpersonation`, wait for new session, navigate to `<route>`, re-apply Per-Load Rules.
4. **Sweep each role (baseline first, then discovered roles in schema/seed order):**
   1. **Switch (non-baseline only):**
      - On first switch, locate the impersonation panel, note `beforeSeq`, `dispatch ToggledPanel`, `wait {since: beforeSeq, instance}`, read `queries.users.2.users`, and cache `role -> userId` for all remaining roles (log & skip any role with no user).
      - `dispatch RequestedImpersonation {userId}`, wait for `/` reload (new session ID), navigate to `http://localhost:5173/<route>`, resize to `390x844`, apply Per-Load Rules.
   2. **Confirm access:** Read the panel's `props.currentUser.role`. If redirected or permission-denied, capture once (`"redirected"` or `"access-denied"`) and continue to next role.
   3. **Inspect page:** `find_instances {selector: "main > *"}` (if empty/ambiguous, pick page instance from `list_instances`). Read narrowed `get_state` (`path`) and `get_message_schema`.
   4. **Plan states:** Cover mount, tabs, filters, toggles, dialogs/sheets, empty forms, and empty/invalid-form validation errors. Skip messages that persist or mutate records (valid submit, save, sign, pay, void, delete) unless explicitly requested.
   5. **Capture mount.**
   6. **Capture interactive states:** For each message: record `beforeSeq` -> `dispatch` -> `wait {since: beforeSeq, instance}` returning `afterSeq` -> `diff_state {seq: afterSeq}`. Empty diff = unreachable (log & skip). Otherwise capture, then close via inverse message or reload + Per-Load Rules.
   7. **Capture loading state:** `list_entries {instance, filter: "messages"}`; pick `seq` immediately before the page-populating `QueryChanged` (skip if absent). Call `show_entry {seq}`, capture, and **always** call `resume` immediately (even on capture failure).
   8. **Desktop pass (only if requested):** Resize to `1440x900`, capture mount/key states with `(desktop)` suffix.
5. **Teardown:** Locate the impersonation panel, `dispatch RequestedStopImpersonation`, wait for new session to confirm exit, then close the tab or run `$B stop`.
6. **Report:** Return the table from `tmp/screenshots/<module>_index.md` plus skipped states and reasons. Never paste raw `get_state` payloads.
