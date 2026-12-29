---
name: pr-brief
description: "Walk the user through a single PR or branch on one screen: verdict, size bar, Mermaid change map, confidence, and risk."
---

# PR brief

One PR per message. The reviewer should know what it does, how big it is and where it lands in ten seconds, before reading any detail.

## Gather with the helper script

Run from the repository root (`{{SKILL_DIR}}` is the folder containing this `SKILL.md`, not the target repo's `scripts/`):

```sh
node "{{SKILL_DIR}}/scripts/pr-brief.mjs"
```

The script prints one JSON object. Exit 1 means `ok` is false and `blocker` contains `code` and `message`; print that message on the first line and stop. The script discovers the current branch, remote, default branch, merge base, PR or MR URL through `gh` or `glab`, commits from `mergeBase..HEAD`, and `git diff --numstat` entries with buckets `app`, `tests`, `docs`, `config`, and `other`.

Use `diff.buckets` for the size bar and table, `diff.entries` for the change map, `commits` for the commit check, and `prUrl` for the link. If `prUrl` is null, write `no PR URL found` and name the branch. Do not guess values outside the script output.

Before writing the brief, check that `commits` contains only this PR's work. Stray commits, such as unreviewed visible work riding along or already-shipped commits from an old base, are a blocker. Say so on the first line and stop.

## Format

```
### <PR title in plain words> · <branch> · <status: ready / in review / needs you>

**PR:** [<PR/MR title or #id>](<PR/MR URL>) · preview link if there is one

**What changes for people:** one sentence.
**Ask:** ship / review the video / pick an option. -> My pick: ...

**Size:** app +58 -35 · tests +316 -95 · docs +27 · 24 files
`app ██░░░░░░░░ tests ████████░░`        (ten blocks split by share of lines)

| Area | Files | Lines | What |
| --- | --- | --- | --- |
| Voice | 3 | +46 -24 | ... |

<mermaid: one `flowchart LR` map, areas as subgraphs, changed files as nodes, arrows for the call path the change adds or fixes. Mark new files ★ and fixed spots in red. 12 nodes max.>

<mermaid: a sequence diagram of before -> after only when behaviour changes over time (sync, gestures, animation). Before and after as two short diagrams, or one diagram with the broken step marked ✗.>

**Confidence:** high / medium / low — one line on why (review depth, live check, or what gives confidence; skip generic "tests pass" boilerplate).

**Risk:** blast radius in one line, plus what isn't verified.
```

## Rules

- Link the PR or merge request as a full clickable URL on the line under the heading, plus a preview link if one exists. Never just "#12345" and never assume GitHub. If no PR or MR URL exists, write `no PR URL found` and name the branch.
- Plain words first. Use file names only in the table and the diagram.
- The size bar is real-code vs tests vs docs. Focus on how much of it is app code.
- Put **Confidence** and **Risk** on their own separate lines so both stand out immediately.
- Drop generic `**Proof:** ran tests` filler. Only include a video, preview link, or measured benchmark when one actually exists.
- Keep the Mermaid small enough to read on a phone: 12 nodes max, short labels.
- Leave out anything that doesn't help the reviewer decide.
