# Module record

A record helps someone change a module without breaking it.

**Include a rule** when breaking it harms money, access, data or a public contract, when it cannot be deduced from one file, or when it already broke once. Link schemas and configuration instead of copying them. If the record outgrows its target, split it by responsibility.

## Template

Replace every placeholder, translate the prose and headings, and delete sections that add nothing. Always keep purpose, rules and limits.

````markdown
---
type: record
module: "{{module}}"
status: draft
commit: "{{commit at which the whole scope was reviewed, or unknown}}"
reviewed: "{{YYYY-MM-DD or unknown}}"
coverage: partial
review_scope: "{{whole module, or the responsibilities covered}}"
owner: unknown
rule_reviews: {}
retired_ids: []
---

# {{Module}}

## Purpose

{{Who depends on it, what it guarantees and where its responsibility ends.}}

**Start reading at** `path#Symbol`, then `path#Symbol`.

## Rules

### RN-{{MOD}}-{{nn}} · {{one sentence that can be true or false}}

{{Conditions, actor and exceptions.}}

- **Enforced in:** `path#Symbol`
- **If it breaks:** {{consequence, what is already stored and what stays unchanged}}

| Case | Evidence | Source | Result or gap |
| --- | --- | --- | --- |
| {{case, starting with its brief ID if it has one}} | {{tested, implemented, unverified or contradicted}} | {{commit, test path and name, or `path#Symbol`}} | {{what was observed or is missing}} |

## Access and data

| Actor and scope | Action | Enforced in | When denied |
| --- | --- | --- | --- |
| {{...}} | {{...}} | `path#Symbol` | {{...}} |

{{Categories of sensitive data, where they are stored and where they are sent.}}

## Critical flows and recovery

{{Order of effects, commit point, partial failure, how it is noticed and how to recover. Only flows that cross files or services.}}

## Changing it safely

- {{A change that looks harmless, the rule it endangers and the check that shows it.}}
- **Tests:** {{exact command}}

## Decisions

- {{Decision}}. Reason: {{reason and source, or unknown}}. Rejected: {{option and reason, or unknown}}.

## Limits and open questions

- {{What was not reviewed, conflicts, and missing evidence.}}

## Retired IDs

| ID | Reason and source | Replaced by |
| --- | --- | --- |
| {{ID}} | {{...}} | {{ID or none}} |
````

List each retired ID in `retired_ids` too, so that the script can protect it.

## Example of evidence per case

Start `Case` with the brief's case ID when one exists (`B · Retry after a lost response`), or a short concrete case name when documenting directly from code. Every `tested` row must include the commit SHA where the test passed in `Source`.

```markdown
| Case | Evidence | Source | Result or gap |
| --- | --- | --- | --- |
| B · Retry after a lost response | tested | 4f2c9e1, `tests/orders.test.ts`, `RN-ORD-04 B` | Same ID, one order, one event |
| D · Two requests at once | implemented | `db/schema.sql#orders_key_unique` | No concurrent test |
| One confirmation event | unverified | `src/orders.ts#publish` runs after the commit | A crash between both was not checked |
```

One label for the whole rule would hide two gaps.

## Two kinds of commit

- **Review commit:** the code against which a rule was read. It is `commit` for the document, or `rule_reviews` for a rule reviewed later on its own.
- **Test commit:** where a case passed. It stays in its row and can be older. Never use it as a review commit.

## Update

1. Run `docs.py affected docs/modules/module.md` (pass `--target REV` when checking against a commit other than `HEAD`). It compares each review commit with the target across the whole repository, and names the rules whose cited files changed.
2. Read the list of files that are not cited. Callers, policies, configuration, versions and constraints can change a rule whose own code did not change. Look there for new rules too.
3. For each affected rule, read the code again. If it only moved, repair the citation. If behavior changed, follow Conflicts in SKILL.md. If it disappeared, look for its replacement and report the gap.
4. Run the tests of the affected cases again. If you cannot, change `tested` to `implemented`. Leave unaffected rows alone.
5. Record what you reviewed:

   | You reviewed | Do this |
   | --- | --- |
   | Everything marked `RECHECK`, and the uncited files. What says `same` needs no rereading. | Set `commit` and `reviewed`, and empty `rule_reviews` |
   | Only part of it | Leave `commit` and `reviewed`, add `RN-ORD-04: "20b743c"` under `rule_reviews`, and keep `draft` |

**Why partial reviews need their own commit.** A record reviewed at A says six guests. At B the limit becomes eight and only that rule is refreshed. At C the limit returns to six. Comparing A with C shows no change, so the record would keep saying eight. Comparing B with C catches it.

## Status

- `current`: every claim in `review_scope` was checked at one commit, with no uncommitted changes in cited files and no contradiction. `coverage` can be partial.
- `draft`: anything else, including reviews at different commits.
- `retired`: the module was removed, with a source that confirms it.
