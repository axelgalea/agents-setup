---
name: git-commits
description: Use whenever the user asks to create, prepare, or amend a Git commit, write a commit message for current changes, commit a specific part of the work, commit everything, or commit and push to master, main, or any other branch. Match requests like "commit this", "commit this part of the work", "commit everything", "stage and commit", "commit & push", and "commiting these changes", even when they are part of a larger task. Runs a single local script to stage, generate a commit subject when needed, commit, and push.
---

# Git commits

Finish any requested code changes first. Then run `scripts/commit.sh` (located in this skill's directory) in one shell call. Do not spawn a subagent or look up models.

## Scope

- "Commit this part of the work" or a named feature: pass only the paths for that work after `--`. Check `git status --short` first only if you are not sure which files belong to that scope. The script uses `git commit --only` for explicit paths, so unrelated staged or unstaged files stay untouched.
- "Commit everything": pass `--all`.
- "Commit what is staged": omit `--all` and paths.
- If a single file mixes changes from two unrelated tasks, tell the user before committing so you do not bundle unrelated hunks.

## Message

- If you already know the changes from this conversation, pass `-m "<subject>"` so the script skips the extra model call.
- If the working tree has unfamiliar or large changes you have not inspected, omit `-m`. The script pipes recent commit subjects, `git diff --cached --stat`, and a bounded staged diff (excluding lockfiles) to a fast model to write the subject.
- For a commit message request without changing Git state, pass `--dry-run`.

## Pushing

- Push only when the user asks. Pass `--push` to use the configured upstream, or pass `--remote <remote>` and `--branch <branch>` when specified. Stop if the push target is unclear.
- Do not force-push or rewrite history without explicit authorization. Use `--amend` only when the user asks to amend.

## Examples

```bash
# Commit only one part of the work and push to master
scripts/commit.sh -m "Add git-commits script" --branch master -- skills/git-commits README.md

# Commit everything, generating the subject from the diff, and push to upstream
scripts/commit.sh --all --push

# Draft a commit message without committing
scripts/commit.sh --dry-run --all
```

Report the printed commit hash, subject, push destination if pushed, and any error.
