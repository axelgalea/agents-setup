# Delivery and closure

Closing compares what was agreed with what was delivered, case by case. Start from the brief and not from the plan or the tests, so that a dropped case cannot disappear unnoticed.

## Status

| Status | Evidence it needs |
| --- | --- |
| `draft` | A proposal, or an approval that nobody can show |
| `approved` | Explicit approval of this version, with no `blocking` question left |
| `implemented` | Approval, every case still in force verified at the `delivered` commit, and at least one `verified` case |
| `shipped` | All of the above, and evidence in `release` that this commit reached its target |
| `superseded` | An approved replacement covers everything that remains. Link both ways, with no `open` or `deferred` cases. |
| `retired` | A recorded decision cancelled everything that remains. Give reason and source, with no `open` or `deferred` cases. |

Take the steps in order. A merge, a green build or a request to close proves none of the earlier ones. A merge counts as a release only if the project defines it that way.

## Procedure

1. **Establish the facts:** approved version, approval source, delivered commit and release target. Without a shown approval, keep the brief in `draft`, report the delivery separately and never backfill the approval.
2. **List every rule and case of the brief,** including those that no plan or test mentions.
3. **Follow each case** to the code that enforces it, the assertion that checks it and a run at the delivered commit, as [checks](checks.md) explains. Look for forbidden side effects too.
4. **Give each case one disposition:**

   | Disposition | Use it when |
   | --- | --- |
   | `verified` | Every required check passed at the delivered commit and nothing contradicts it. A manual check counts only if the brief allows it. |
   | `open` | Proof is missing, a check failed or was skipped, or the code differs from the agreement |
   | `deferred` | A recorded decision postponed it. The brief stays open. |
   | `withdrawn` | A recorded decision dropped it |
   | `replaced` | A recorded decision moved it to another rule. Name it. |

5. **When the code differs from the agreement,** show both versions and ask which one is intended. If the new behavior, or less evidence, is accepted, write the amendment and its source in the closure section and judge the case against it.
6. **Update the module record** with each lasting rule, its ID and its evidence per case. If there is none, create one with `coverage: partial`. Withdrawing a proposed change to a live rule leaves the live rule active. Put an ID in the record's `retired_ids` only when the rule was removed or never took effect.
7. **Append the closure section,** and set `delivered`, `release` and `status`. Change nothing else in the approved body. Reference each case by its leading ID (`RN-ORD-04 / A`). On a later run, keep the earlier rows and add new ones below. The last row of a case counts.

```markdown
## Closure of version 1

Approval: {{source}}. Delivered: {{commit}}. Release: {{source, or not evidenced}}.

| Rule / case | Disposition | Evidence and result | Decision or gap | Record |
| --- | --- | --- | --- | --- |
| RN-ORD-04 / A | verified | 4f2c9e1, `orders.test.ts`, order and event counted | none | [orders](../modules/orders.md) |
| RN-ORD-04 / D | open | 4f2c9e1, no concurrent test | Add the agreed test | [orders](../modules/orders.md) |
```

If any case is `open` or `deferred`, the brief stays `approved`. If no case is `verified`, use `superseded` (with a link to the replacement brief) or `retired` (with reason and source).

## Afterwards

A closed brief can mislead an agent that reads it as current. Offer to archive it, or to delete it if no retention duty applies, once every ID appears in a record as a rule or in `retired_ids`. Wait for approval, then repair the links.
