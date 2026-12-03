---
name: effect-review
description: Reviews changed TypeScript against the code rules and Effect guidance in the `effect` skill. Use when the user asks to review code, a diff, a branch, or a pull request, and before you commit TypeScript changes. Use with `effect`.
---

# Effect review

Review the changed TypeScript against the `effect` skill: its "Code rules"
section, its defaults, its boundary rules, its table of renamed APIs, and the
references that match the changed code. One read-only subagent does the
review. You check its findings and fix the confirmed ones.

## 1. Find the change

1. Run `git status --short`. Do not stash, discard, or include unrelated
   changes.
2. Pick the base. Use the base the user names. For a pull request, use
   `git merge-base HEAD origin/<base branch>`. Otherwise use
   `git merge-base HEAD origin/<default branch>`, or `HEAD` when there is no
   remote and only uncommitted changes matter.
3. List the changed `.ts` and `.tsx` files from base to working tree, with
   untracked files. Leave out generated files, lockfiles, `repos/`, and
   `node_modules/`. If nothing is left, say so and stop.
4. Run the project's type check on the change. Note failures in the brief
   instead of sending code that does not compile without saying so.

## 2. Pick the references

Find the path of the `effect` skill's `SKILL.md`. Read the changed files'
imports and choose the references from its task table that match, such as
`references/sql-models.md` for `effect/sql` or `references/atom-react.md` for
`@effect/atom-react`. Pick only what the change touches. If the change also
touches `effect-authorization` or `effect-project` concerns, add that skill's
`SKILL.md`.

## 3. Start the reviewer

Start one `explore` subagent with this brief, filled in:

```
Review only. Do not edit files, run Git write commands, or start subagents.

Repository: <absolute path>
Diff: git diff <base> -- <paths>   (also read the untracked files: <list>)
Changed files: <list>
Type check: <result>

Read these first:
- <path to effect SKILL.md>: the "Code rules" section, "Defaults for every
  task", "Boundary rules", and "Names that changed".
- <reference paths>

Report only problems in the changed lines. Ignore older code in the same
files. For each finding return:
- file and line
- source: the rule text or the reference file and section
- the quoted code
- why it breaks the rule
- confirmed or uncertain

Also report outdated Effect APIs from "Names that changed" and any API you
cannot find in repos/effect. Return an empty list if you find nothing.
```

Wait for the reply. Do not edit the files under review while it runs. A
timeout or an error is not a clean review.

## 4. Check and fix

1. Check each finding against the code and the rule's stated exceptions.
   Reject findings that do not apply, with a one-line reason each.
2. Fix the confirmed findings with the smallest change that keeps behavior
   the same. Ask the user before a fix that changes behavior or reaches
   outside the change. Never change a rule to silence a finding.
3. Run the type check and the tests for the changed files.
4. If you fixed anything, run one more round on the fixed files only. Stop
   after two rounds.

## 5. Report

List the confirmed findings and their fixes, the rejected findings and why,
the open findings after two rounds, and the check results. Say which files
the review covered. A clean review covers only the changed lines, not the
whole repository.

If a finding shows a preference that is not a rule yet, offer to add it with
the "Saving a correction" steps in the `effect` skill.