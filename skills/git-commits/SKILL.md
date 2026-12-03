---
name: git-commits
description: Use whenever the user asks to create, prepare, or amend a Git commit, write a commit message for current changes, or commit and push to master, main, or any other branch. Match requests like "commit this", "stage and commit", "commit & push", and "commiting these changes", even when they are part of a larger task. Delegate the commit work to a fast, low-cost subagent.
---

# Git commits

Delegate the requested commit work to one general-purpose subagent before running any Git write commands. If the request also calls for code changes, finish those first and then delegate the Git work.

Look up the available chat models with the OpenCode models tool. Choose between GPT-6 Luna (`openai/gpt-6-luna#low`) and Haiku 5.5 (`claude-agent/haiku#low`). Prefer the lower-priced option when both prices are listed, with speed as the tiebreaker. If pricing is missing, start with standard GPT-6 Luna. Use the other named model if the first is unavailable. Pass the exact model ID and a supported low-effort variant to the subagent tool. If neither model can run, report the blocker rather than silently using a different model.

Give the subagent the repository path, the user's Git request, and the intended changes. Tell it to follow the repository instructions and commit conventions, inspect staged and unstaged changes, and include only changes within the requested scope. For a commit message request, draft the message without changing Git state.

Push only when the user asks. Use the requested branch and remote when specified. Otherwise, use the branch's configured upstream, or stop if the target is unclear. Do not force-push or rewrite history without explicit authorization.

Have the subagent verify the result and return the commit hash and subject, the push destination if applicable, and any blocker. Report the result to the user.
