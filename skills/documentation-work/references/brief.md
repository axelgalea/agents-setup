# Change brief

A brief lets someone approve a feature or behavior change before it is built. Record what the code cannot say: the problem, the limits, the rejected options and the expected behavior. Split independent changes before you cut a high-risk case.

## Template

Replace every placeholder, translate the prose and headings, and delete sections that add nothing. Always keep outcome, options, proposed behavior and open questions.

````markdown
---
type: brief
version: "1"
status: draft
baseline: "{{commit inspected, greenfield or unknown}}"
modules: ["{{module}}"]
owner: unknown
approved_by: none
delivered: none
release: none
updated: "{{YYYY-MM-DD}}"
---

# {{Observable change}}

## Outcome and scope

{{Who has the problem, what happens today and what will be observably different.}}

- **Preserve:** {{guarantee that must survive}}
- **Out of scope:** {{what a reader could expect, and why it is excluded}}

## Current behavior

- **Baseline:** {{fact}} (`path#Symbol`)

## Options

| Option | Benefit | Cost or risk | Decision and reason |
| --- | --- | --- | --- |
| Do nothing | {{...}} | {{...}} | {{...}} |
| {{Option}} | {{...}} | {{...}} | {{...}} |

## Proposed behavior

### RN-{{MOD}}-{{nn}} · {{one sentence that can be true or false}}

**Proposed ({{new, modified or removed}}).** {{Actor, conditions, result and forbidden side effects.}}

**Why:** {{harm or cost if it breaks}}

| Case | Starting state | Action | Expected result and what stays unchanged | Required check |
| --- | --- | --- | --- | --- |
| A | {{real values}} | {{action}} | {{success and stored effects}} | {{test level and what it asserts}} |
| B | {{boundary or failure}} | {{action}} | {{rejection or recovery, and unchanged state}} | {{test level and what it asserts}} |

## Contract

{{Changed interface, compatibility and failure behavior.}}

## Open questions

| Question and consequence | Rules | Proposed default | Approval | Who decides |
| --- | --- | --- | --- | --- |
| {{...}} | {{IDs}} | {{...}} | {{blocking or non-blocking}} | {{role or unknown}} |
````

## Write rules that can fail

- One obligation per rule. Split two results that can change separately.
- Describe the result, not the clicks or the implementation.
- Start column 0 of each case row with a unique short ID (`A`, `B`, `A1`), optionally followed by ` · short label` (for example, `B · Retry after lost response`). Closure tables and records reference the leading ID.
- Give at least one success and one boundary or failure. For a prohibition, show the denied action and a legitimate one that still works.
- Pick failures by risk: missing permission, invalid input, repeated or simultaneous requests, partial failure, or an external service that does not answer.
- **Try to break each rule.** Look for an implementation that satisfies the words and betrays the intent. Add the smallest case that rules it out.

Weak: "The system must handle retries correctly." Nothing in it can fail. Strong:

```markdown
### RN-ORD-04 · Repeating a confirmation never creates a second order

**Proposed (new).** Within one venue and account, a request key binds one payload to one order and one confirmation event during the agreed retry window.

**Why:** A duplicate charges the customer twice and sends the food twice.

| Case | Starting state | Action | Expected result and what stays unchanged | Required check |
| --- | --- | --- | --- | --- |
| A | K7 is unused | Confirm two soups | Returns O17. One order and one event exist. | integration, `RN-ORD-04 A` |
| B | O17 is stored, the response was lost | Repeat K7 with two soups | Returns O17. Both counts stay at one. | integration, IDs and counts |
| C | K7 belongs to O17 | Repeat K7 with three soups | Conflict. O17 keeps two soups. Counts do not change. | integration, quantity and counts |
| D | K8 is unused | Send two identical requests at once | Both return the same ID. One order and one event exist. | integration, concurrent |
```

Code that looks for the key before inserting passes A, B and C and still creates two orders in D. Checking only the response would miss a second event.

## Contract by surface

| Surface | State |
| --- | --- |
| UI | Entry, main action, validation, 5 states (populated, empty, loading, error, disabled or unauthorized), recovery and focus after a failure. Link the design system for shared states. |
| API, CLI or library | Caller and permission, input, output, errors, compatibility with current clients, behavior when repeated |
| Access and privacy | Actor, tenant and resource, where it is enforced, revocation, what a denial reveals |
| Jobs and events | Trigger, order, maximum duration, retries, duplicates, permanent failure and who learns of it |
| Data and migrations | Allowed transitions, races, old and new code together, verification, rollback or why it is impossible |
| Formal requirement | The clause, its rule, the expected evidence and the approver. Never state compliance. |

Use a transition table when permissions depend on state, and a sequence diagram when order changes the result.

## Approval

1. Set `approved` only when someone with authority approves this version and no `blocking` question remains in Open questions. Write who, where and when in `approved_by`.
2. Never edit an approved body to match what was built. For a material change, copy it to a new draft with the next `version` and links both ways. The approved one stays in force meanwhile.
3. For `superseded`, link the approved replacement brief. For `retired`, record the cancellation reason and source. Neither may leave `open` or `deferred` closure rows.
4. When an option is costly to reverse, offer a decision record while the reasons are known.

For planning, hand over every ID with its cases and required checks. If a plan exists, report each case that no task covers.
