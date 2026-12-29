# Change brief

````markdown
---
type: brief
version: "1"
status: draft
baseline: "{{commit, greenfield or unknown}}"
modules: ["{{module}}"]
owner: unknown
approved_by: none
delivered: none
release: none
updated: "{{YYYY-MM-DD}}"
---

# {{Observable change}}

## Outcome and scope

{{Who has the problem, what happens today, what will be different.}}

- **Preserve:** {{guarantee that must survive}}
- **Out of scope:** {{what a reader could expect, and why not}}

## Options

| Option | Benefit | Cost or risk | Decision and reason |
| --- | --- | --- | --- |
| Do nothing | {{...}} | {{...}} | {{...}} |

## Proposed behavior

### RN-{{MOD}}-{{nn}} · {{one sentence that can be true or false}}

**Proposed ({{new, modified or removed}}).** {{Actor, condition, result, forbidden side effects.}}

| Case | Starting state | Action | Expected result and what stays unchanged | Required check |
| --- | --- | --- | --- | --- |
| A | {{real values}} | {{action}} | {{success}} | {{test level and assertion}} |
| B | {{boundary or failure}} | {{action}} | {{rejection or recovery}} | {{test level and assertion}} |

## Contract

{{Interface, permissions, errors, compatibility, migration and rollback.}}

## Open questions

| Question and consequence | Rules | Proposed default | Approval | Who decides |
| --- | --- | --- | --- | --- |
| {{...}} | {{IDs}} | {{...}} | {{blocking or non-blocking}} | {{role or unknown}} |
````

## Rules

- If the change is small, reversible and nobody asked for a brief -> skip it and give acceptance criteria.
- If a rule holds two results that can change separately -> split it.
- If wrong code could still satisfy a rule -> add the case that exposes it. Try: no permission, invalid input, repeated or simultaneous requests, partial failure, a dependency that does not answer.
- If it decides who sees data, moves money or deletes records -> `blocking` question.
- If a rule is refined -> keep its ID. If it is replaced -> new ID, linked both ways. Never reuse an ID.
- If someone with authority approved this version and nothing is `blocking` -> `approved`, with who, where and when in `approved_by`.
- If an approved brief must change -> copy it to a new version. Never edit the approved one.

## Close

Start from the cases of the brief, not from the tests. Add below the approved text:

```markdown
## Closure of version 1

| Rule / case | Disposition | Evidence and result | Decision or gap | Record |
| --- | --- | --- | --- | --- |
| RN-ORD-04 / A | verified | 4f2c9e1, `orders.test.ts` | none | [orders](../modules/orders.md) |
```

| If | -> Disposition |
| --- | --- |
| Its check passed at the delivered commit | `verified` |
| Proof is missing, or the code differs | `open` |
| A recorded decision postponed, dropped or moved it | `deferred`, `withdrawn` or `replaced` |

| If | -> Status |
| --- | --- |
| Any case is `open` or `deferred` | `approved` |
| All are closed and one is `verified` | `implemented`, with the commit in `delivered` |
| There is also proof that it reached users | `shipped`, with the proof in `release` |
| An approved brief replaces it | `superseded`, linked both ways, no case left `open` or `deferred` |
| It was cancelled | `retired`, with reason and source, no case left `open` or `deferred` |

Then copy each lasting rule, with its ID, to the module record.
