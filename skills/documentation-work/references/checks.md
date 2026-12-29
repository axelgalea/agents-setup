# Evidence, checks and handover

## Script

Python 3.8+, standard library only.

| Command | What it does |
| --- | --- |
| `ids [MOD]` | Lists the IDs used in the working tree, commit messages and the git history of docs and tests, plus the next free ID. `provisional` means history is incomplete. It misses a deleted ID that only ever lived in source files. |
| `affected RECORD` | Compares each review commit against `--target REV` (default `HEAD`) across the whole repo and lists rules to recheck plus uncited changed files. |
| `scope PATH...` | Lists code files with line counts, the tests that match them, documents that cite them, uncommitted files and the commit. Above 4,000 lines it also splits them into at most 4 `lanes`. `--lanes N` sets the number, and `--lanes 0` turns readers off. |
| `notes RUN` | Checks readers' notes against the code: each symbol exists, and each quote is in its file. Prints accepted notes riskiest first, plus `errors`, `unread` files and the symbols to `read_yourself`. `RUN` holds `scope.json` and one `LANE.json` per reader. |
| `check DOC` | Validates format, links, `path#Symbol` citations, IDs, case tables, status gates, and possible secrets. Works on any Markdown file. |

Options: `--repo PATH`, `--prefix RN`, `--target REV` (`affected` only), `--text`. Exit codes: `0` clean, `1` findings/work, `2` could not run.

Fix every `error` and judge every `warning`. If the script is wrong, keep the correct text and report it. A clean result proves the document is well formed, not that it is true.

## Evidence

| Label | Meaning |
| --- | --- |
| `tested` | An automated assertion for this case passed at the commit named in the row, in a run you saw or can link |
| `implemented` | You read the code that enforces it, or `docs.py notes` accepted a reader's quote of it. No qualifying test passed. |
| `unverified` | Evidence is missing, ambiguous or out of reach. Say what is missing. |
| `contradicted` | Credible evidence disagrees with the claim. Show both sides. This wins over a passing test. |

If an older record uses other labels, choose the new one by reading the evidence, not by renaming.

For each case:

1. Name the actor, the condition, the result, what is stored and what must not happen.
2. Find where it is enforced. A hidden button is not an access check. For concurrency, read the transaction or constraint. For events, separate storing, publishing and consuming.
3. Read the test's setup and assertions. **Would it fail if this guarantee disappeared?** If not, the case is `implemented`, whatever the test is called. Watch for skips, mocks that replace the enforcement, and assertions that only look at the status code. Decide by reading or in a scratch copy, never by editing the project.
4. Run the narrowest safe command, after reading it. Never use production, shared services or real credentials. A run with uncommitted changes does not prove the commit.

## Checklist

The script cannot judge these:

- [ ] Each cited symbol supports its sentence.
- [ ] The document follows the Rules in SKILL.md.
- [ ] You tried to break each new or changed rule with an implementation that fits its words.
- [ ] The diff touches only what was requested.

## Independent review

Start one fresh read-only reviewer with the reviewer card in [cards](cards.md). Leave out your reasoning, because it invites agreement. It returns one verdict per case:

| Verdict | Then |
| --- | --- |
| `supported` | Keep it |
| `contradicted` | Correct it, or follow Conflicts in SKILL.md |
| `not provable` | Lower the evidence label, or make the rule precise enough to test |

Apply one round of fixes and check again.

## Handover

In this order:

1. Path, mode, status, and the commit and scope reviewed.
2. Decisions the user must make, with `blocking` questions first.
3. Contradictions, cases without a passing test, and corrections that followed the code.
4. Checks you ran, checks you could not run and why, whether the review was independent, and model substitutions.
5. For a brief, the IDs and cases for planning.

**For an audit,** edit nothing and skip commands that write files. Report findings with the most serious first: severity, path and rule, the claim, the evidence, the consequence and the smallest fix. `high` causes harm or breaks a contract, `medium` misleads or omits an important rule, `low` costs time. Say when the likely fault is in the code. End with what you reviewed and what you did not, even with no findings.
