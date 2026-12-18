# Production Resilience, Multi-Scope & Destructive Friction

## 1. 10-State Resilience Matrix (`AsyncResult.builder` + `Array.match`)

Handle every applicable state explicitly without implicit fallbacks:

| State | Required UI behavior |
| --- | --- |
| `Loading` (`Initial`) | Geometry-matched `Skeleton` mirroring the loaded layout. Delay standalone `Spinner` `150-250ms`. Never flash premature empty copy. |
| `Refetch / In-flight` | Retain previous `Success` data visible during background refresh or mutations (zero skeleton flash). |
| `Empty` | Distinguish true empty history from zero filter matches (include `"Clear filters"`). Use compact single-line empty bar on overview screens. Omit CTA if the page header already has it. |
| `Ready` | Active scope, records, aggregates, and permitted actions strictly agree. |
| `Saved / Mutated` | Single confirmation announcement (`aria-live="polite"`), targeted invalidation, and focus restoration. |
| `Error` (`Failure`) | Map typed Effect errors to human copy + retry trigger (inline near trigger for mutations; top `role="alert"` for page/form). Never leak error codes, stack traces, `undefined`, or `NaN`. Critical totals/metrics NEVER silently fall back to `0`. |
| `Partial / Degraded` | Isolate section failures to a block-level `ErrorCard` with local retry instead of blanking the whole screen. |
| `Long-running (>2s)` | Determinate or indeterminate progress indicator, duplicate-trigger lock (`h.isRunning`), and safe cancel or background completion notice. |
| `Timeout / Reconciling` | High-stakes or legally binding mutations (payments, approvals, signatures) require client idempotency keys. On network drop/timeout, enter `"Verifying status…"` and reconcile against server truth before allowing retry. NEVER allow blind double-submit. |
| `Forbidden / Offline` | Follow explicit hidden vs. disabled-with-reason policy for unauthorized actions. Show persistent offline banner and lock mutating controls when offline. |

## 2. Multi-Scope & Role Invariants

- **Immediate state clear on scope switch:** When switching tenant, organization, corps, or fiscal period, clear stale records, selections, and open drawers immediately before fetching the new scope.
- **Context-lock banner:** Inside write, approval, signature, or export flows of multi-scope apps, display a persistent, non-dismissible banner naming the active scope.
- **Theme != Role:** Never encode roles or permissions via light/dark themes. Use a persistent structural cue (header badge/banner + role-scoped navigation).

## 3. Feedback Surfaces & Destructive Friction Tiers

**Map severity to surface:**

- Field validation -> inline error under `Field` (`aria-describedby`).
- Section/page fetch failure or context warning -> inline `Alert` / `ErrorCard` (`role="alert"`).
- Non-blocking completion or undoable action -> `Toast` (`aria-live="polite"`).
- Persistent item state -> semantic `Badge` (icon/text + tinted surface, never color alone).
- Irreversible high-impact decision -> blocking `Dialog`.

**Destructive friction ladder:**

| Action tier | Pattern | Requirements |
| --- | --- | --- |
| **Frequent reversible toggle** | Optimistic update + rollback | Instant visual toggle; revert and announce error inline/toast on failure. |
| **Trivial / reversible edit** | Execute immediately + Undo toast | No confirmation modal; expose `"Undo"` action in toast. |
| **Irreversible / destructive** | Confirmation `Dialog` | State exact blast radius (`"14 invoices"`), keep cancel focused/safe, label confirm CTA with destructive verb (`"Delete 14 invoices"`), lock on pending (`"Deleting…"`). |
| **Legally binding / critical** | Context-locked `Dialog` (+ typed confirm if bulk/permanent) | Display active scope lock, idempotency protection, and dirty-state backdrop guard. |
