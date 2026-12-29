# Module record

````markdown
---
type: record
module: "{{module}}"
status: draft
commit: "{{commit reviewed, or unknown}}"
reviewed: "{{YYYY-MM-DD or unknown}}"
coverage: partial
review_scope: "{{whole module, or what was covered}}"
owner: unknown
rule_reviews: {}
retired_ids: []
---

# {{Module}}

## Purpose

{{Who depends on it, what it guarantees, where its responsibility ends.}}

**Start reading at** `path#Symbol`.

## Rules

### RN-{{MOD}}-{{nn}} · {{one sentence that can be true or false}}

- **Enforced in:** `path#Symbol`
- **If it breaks:** {{consequence}}

| Case | Evidence | Source | Result or gap |
| --- | --- | --- | --- |
| {{A · short name}} | {{label}} | {{commit and test, or `path#Symbol`}} | {{observed or missing}} |

## Access and data

| Actor | Action | Enforced in | When denied |
| --- | --- | --- | --- |
| {{...}} | {{...}} | `path#Symbol` | {{...}} |

## Failure and recovery

{{Order of effects, partial failure, how it is noticed, how to recover.}}

## Changing it safely

- {{Change that looks harmless, rule it breaks, check that shows it.}}
- **Tests:** `{{command}}`

## Limits and open questions

- {{Not reviewed, conflicts, missing evidence.}}
````

## Rules

- If breaking it harms money, access, data or a public contract, spans files, or broke before -> make it a rule. Otherwise leave it out.
- If it needs an ID -> `RN-MOD-01`, `MOD` of 2 to 6 capitals or digits, number from `DOCS ids MOD`. Run it again before you finish.
- If the record passes 2,000 words or 25 rules -> split it by responsibility.
- If a rule was removed -> put its ID in `retired_ids`, with the reason in the text. Never reuse it.
- If the whole scope was checked at one commit with no contradiction -> `current`. Otherwise `draft`.

| If | -> Evidence |
| --- | --- |
| You saw a test pass that would fail without the behavior | `tested`, with the commit |
| The code enforces it, but no such test passed | `implemented` |
| Evidence is missing | `unverified`, and say what |
| Evidence disagrees | `contradicted`, and show both |

## Update

- If `affected` says `recheck` -> read that code again and rerun its tests. If you cannot run them -> `tested` becomes `implemented`.
- If it lists `uncited` files -> look there for new or changed rules.
- If you reviewed all of it -> set `commit` and `reviewed`, and empty `rule_reviews`.
- If you reviewed part -> add `RN-ORD-04: "20b743c"` to `rule_reviews` and keep `draft`.
