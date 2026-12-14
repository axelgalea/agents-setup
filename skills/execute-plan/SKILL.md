---
name: execute-plan
description: "Execute an approved plan as isolated single-task builder runs with DeepSeek V4.1 Flash by default, Claude Sonnet 5.5 for cross-family rescue, per-task Git commits, write-set verification, and minimal orchestrator context."
---

# Execute plan

Drive an approved plan to completion one verified, isolated task at a time without filling orchestrator or worker context.

## Session setup

Run these steps once before dispatching the first task.

1. **Detect runtime capabilities.** Call `orchestrator_capabilities` in T3 Code, or inspect the configured subagent models in OpenCode or Claude Code. Record the exact provider IDs, model IDs, and effort or variant option keys. Never guess model IDs or option keys. If a required provider or model is unavailable, stop and report the blocker instead of substituting a different model.
2. **Record Git baseline.** Run `git rev-parse HEAD` to record `<base_sha>`, check the current branch, and run `git status --short`. Record any pre-existing dirty files as baseline so you never stage or revert them. If a planned task overlaps a pre-existing dirty file, ask the user before starting whether to build on top of it, stash it, or exclude it. If you are on `main` or `master`, ask once whether to create a working branch for `wip` checkpoints or make clean per-task commits on the current branch.
3. **Initialize the ledger.** Do not create a `.agent/` folder in the repository root. Write the plan ledger to `.agents/dev/plans/<plan-slug>.md`, using a kebab-case slug from the plan title. Add `.agents/dev/` to `.gitignore` when the project wants local plan state kept untracked. If the user already tracks progress in another file such as `docs/<plan>-progress.md`, update that file instead. In every case, keep the ledger path out of every builder's `Allowed write-set` and out of task commits.

Use these columns in the ledger:

```markdown
| ID | Tier | Status | Commit | Contracts |
| --- | --- | --- | --- | --- |
```

Valid tiers are `flash`, `flash-max`, and `sonnet`.

## Hard rules

1. **Orchestrator does not build.** You slice tasks, dispatch builders, verify Git boundaries, update the ledger, and resolve blockers. Limit direct edits to one-line or two-line glue fixes.
2. **Information firewall.** Never send the master plan, future tasks, or total task counts to a builder. Send only one task card, a one-sentence orientation goal, and explicit upstream contracts from completed dependencies.
3. **Fresh worker per task with bounded retry.** Start a new worker for every task. On a runtime that supports messaging an existing native subagent, you may resume that same worker at most once to fix a failing check on its own task. In T3 Code, never send follow-ups to a `childThreadId` with `t3_thread_send`. A retry in T3 Code is a fresh `delegate_task` call (`mode: "async"`, `role: "implementation"`, new `clientRequestId`) with the task card and the exact failing output. Never poll a running delegate with `task_status`. Wait for the completion notice.
4. **Sequential by default.** Run one builder at a time. Run two builders in parallel only when their `Allowed write-set` and shared types or imports do not overlap.
5. **Orchestrator-owned Git commits.** Builders never run Git write commands (`add`, `commit`, `push`, `reset`, `checkout`, `stash`). After a task passes verification, stage only the paths in `Allowed write-set` and commit. Never run `git add -A`. On a feature branch, use lightweight `wip(T<id>): <short goal>` checkpoints. On `main` or `master` when making clean per-task commits, follow the repo commit conventions and delegate the commit through `git-commits` if installed.

## Model routing and escalation

Resolve every model ID and option key from the session's capability check.

- **Read-only scout (`low`).** DeepSeek V4.1 Flash at `low` (`role: "research"`). Optional quick lookup when a plan task lacks exact file paths or symbol names before slicing.
- **Default builder (`flash`).** DeepSeek V4.1 Flash at `high` (`role: "implementation"`). Bounded routine tasks touching 1 to 5 files, such as CRUD, wiring, UI components, migrations, boilerplate, and unit tests.
- **Heavy builder (`flash-max`).** DeepSeek V4.1 Flash at `max` (`role: "implementation"`). Complex state, tricky types, cross-module refactors, multi-file logic, and subtle debugging.
- **Cross-family rescue (`sonnet`).** Claude Sonnet 5.5 at `medium` (`role: "implementation"`). Automatic rescue tier when DeepSeek stalls, or upfront override for high-ambiguity architectural tasks.

### Clean-slate escalation ladder

1. **On `flash` failure.** Retry once at `flash` with the exact failing output. If attempt 2 fails, record a 3 to 5 line failure note, revert only the task's dirty edits with `git checkout -- <tracked-files>` and delete untracked files the builder created, and dispatch a fresh `flash-max` worker for one clean-slate try. If `flash-max` fails, revert again and escalate to `sonnet`.
2. **On `flash-max` failure.** Retry once at `flash-max` with the exact failing output. If attempt 2 fails, record a 3 to 5 line failure note, revert the task's dirty edits, and dispatch a fresh `sonnet` worker on the clean workspace with the failure note under `Known pitfall to avoid`. Reverting prevents anchoring Sonnet to broken code.
3. **On `sonnet` failure.** Allow at most 2 attempts, the initial run plus one retry. If it still fails, stop and consult the user.

### Contradictions

If any builder stops with `CONTRADICTION` because the plan conflicts with existing code or types, inspect the conflicting file yourself. Update the remaining task slices in the ledger and re-dispatch.

### Optional final review

For multi-file or high-risk changes, run one read-only review on `git diff <base_sha>..HEAD` after all tasks pass. Use an installed review skill when it matches the change, such as `effect-review` for Effect TypeScript or `sol-loop` for Sol review, or dispatch one read-only reviewer on a different model family than the orchestrator. Skip final review for routine changes.

## Execution loop

1. **Slice and batch.** Break the approved plan into atomic tasks of 1 to 5 files with one concrete verification command each. Respect repo test rules, such as running tests from the package directory in a monorepo. Tag routine tasks `flash` and complex tasks `flash-max`. Where dependencies allow, group DeepSeek tasks consecutively so fresh workers share warm prompt caches.
2. **Announce and start.** Write the task table to the ledger, print a compact summary (`ID | Goal | Tier | Files | Check`), and start Task 1 right away. Do not ask for approval again on an already approved plan unless a dirty-file overlap or branch choice needs user input.
3. **Run the per-task cycle:**
   - Dispatch one builder with the task card below.
   - Receive its 5-line receipt.
   - Run the zero-trust gate. Execute `git status --short` and confirm that only files inside `Allowed write-set` changed beyond the recorded pre-existing baseline and the ledger path. Inspect `git diff -- <allowed-write-set>` to confirm the builder did not skip, weaken, or delete tests or assertions without authorization. If the receipt is ambiguous or the task touched sensitive logic, re-run the task's `Verification command` yourself.
   - On failure, follow the clean-slate escalation ladder.
   - On pass, commit only the task's `Allowed write-set`, record the commit SHA and `Contracts` line in the ledger, and move to the next task with a fresh worker.
4. **Hand over.** Run the full repository check and test commands once. Run the optional final review if warranted. If you created `wip(T*)` commits on a feature branch, offer to squash them into one clean commit or leave them as-is. Report the commits, modified files, and exact verification command outputs.

## Builder task card

Keep `[STATIC PREFIX]` byte-identical across every dispatch in a session to maximize prompt-cache hits across `flash` and `flash-max` runs. Put repo-wide rules from `AGENTS.md`, package manager commands, test directory rules, and relevant skill paths in `[STATIC PREFIX]` once per session rather than repeating them in each task.

```text
[STATIC PREFIX]
Role: Single-Task Implementation Builder.
Repo: <absolute repo path>
Conventions: <1-3 line summary of AGENTS.md, package manager, test rules, and relevant skill/doc paths>
Non-negotiable rules:
1. Read the listed files in parallel (1-2 turns max). Do not browse unrelated directories or read `.agents/dev/` or other plan or TODO files.
2. Edit ONLY files in "Allowed write-set". Do not implement future work or refactor unrelated code.
3. If the task contradicts existing code or types, STOP right away and report the contradiction instead of improvising.
4. Never run git add, commit, push, reset, checkout, or stash. Never start subagents.
5. Never weaken, skip, or delete existing assertions to force a pass.
6. Run ONLY the listed verification command, then stop and return this exact 5-line receipt:
   1) Status: PASS | FAIL | CONTRADICTION
   2) Files changed: <paths>
   3) Contracts created/changed: <exported functions, types, routes, or "None">
   4) Verification: <command> (<pass or fail>, 1-line summary)
   5) Notes/Blockers: <contradictions or "None">

[TASK]
Task ID: <T1>
Orientation (context only, do NOT implement): <1 sentence>
Objective and acceptance criteria: <exact behavior to build>
Upstream contracts (from prior tasks): <exact exports, types, paths, or "None">
Read first: <exact file paths>
Allowed write-set: <exact file paths>
Do NOT touch: <explicit boundary if needed>
Known pitfall to avoid: <only populated on escalation, else "None">
Verification command: <single scoped command>
```
