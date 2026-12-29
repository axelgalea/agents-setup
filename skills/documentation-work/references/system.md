# Architecture, decisions, runbooks and migrations

Use the project's own format when it has one.

## Architecture overview

Default to `docs/system.md`. Use the front matter of a record with `module: system`.

1. **Purpose.** Who uses the system, what it provides and what other systems are responsible for.
2. **Modules.** A table with responsibility, entry point, owner and a link to each record. Do not repeat the records.
3. **Structure.** One context or container diagram, with labelled arrows and the same content in text below it.
4. **One operation from start to finish.** Trust checks, who owns each state change, commit points, asynchronous effects and what the caller sees after a failure.
5. **Shared guarantees.** Link the rule in its owning module. Use `RN-SYS-01` only when no module owns it.
6. **Limits.** Separate what the code shows from what you assume about the deployed environment.

Use a sequence diagram for order and a state diagram for allowed transitions. Avoid Mermaid's `C4` types, because support varies between viewers.

## Decision record

Default to `docs/decisions/NNNN-slug.md`. For choices that are costly to reverse.

- Keep `proposed` until someone shows the approval.
- If the code shows the choice but not the reason, write that the reason is unknown.
- Never rewrite an accepted decision. Replace it with a new one and link both ways.

````markdown
# ADR-{{NNNN}} · {{Decision title}}

- **Status:** {{proposed, accepted or superseded}}
- **Date:** {{YYYY-MM-DD}}
- **Source:** {{approver, PR/issue, or unknown}}
- **Supersedes / Superseded by:** {{link or none}}

## Context

{{Constraints, forces and problem that forced a choice.}}

## Decision

{{What was chosen and where it applies.}}

## Options considered

| Option | Benefit | Cost or risk | Why rejected or chosen |
| --- | --- | --- | --- |
| {{Option}} | {{...}} | {{...}} | {{...}} |

## Consequences

- {{Positive, negative and operational trade-offs.}}

## Revisit when

- {{Condition or threshold that would justify reopening this choice.}}
````

## Runbook

Default to `docs/runbooks/failure.md`. Write for the person on duty, about one observable failure.

| Stage | Include |
| --- | --- |
| Detect | Symptoms, who is affected, and what tells it apart from similar failures |
| Diagnose | Read-only checks and what each should show |
| Recover | Authority needed, prerequisites, ordered steps, side effects and when to stop |
| Verify | What proves recovery, and how to reconcile lost, late or duplicated work |
| Roll back or escalate | How to reverse it if possible, whom to call and what evidence to keep |

Take commands from the project. Mark each step that nobody tested as `untested`, and each unknown threshold as `unknown`. Writing a recovery step does not authorize running it.

````markdown
# Runbook · {{Observable failure}}

- **Owner:** {{team or unknown}}
- **Authority to run recovery:** {{role or unknown}}
- **Last tested:** {{YYYY-MM-DD or untested}}

## Detect

- **Symptoms:** {{alerts, logs or user-visible failure}}
- **Impact:** {{who and what is affected}}
- **Rule out:** {{similar failure and how to tell them apart}}

## Diagnose (read-only)

1. {{Read-only check from the project}}. Expected if affected: {{signal or unknown}}.

## Recover

- **Prerequisites:** {{backups, feature flags, maintenance window or none}}
- **Stop if:** {{condition that halts recovery and triggers escalation}}

1. {{Ordered step (`untested` if never rehearsed)}}. Side effects: {{what changes}}.

## Verify and reconcile

1. {{Proof of recovery}}
2. {{How to replay or reconcile lost, late or duplicated work}}

## Roll back or escalate

- **Rollback:** {{reverse steps, or why rollback is impossible}}
- **Escalate to:** {{role/channel or unknown}}. Attach: {{logs, IDs, timestamps, with no secrets or PII}}.
````

## Migrating existing docs

1. List the claims that still matter and the links that point to the document.
2. Check each claim against the code, then give it a destination, a visible conflict or a sourced retirement.
3. Keep IDs, decisions, approvals and retention duties.
4. Show what moves, what is dropped and why, and which links change.
5. Leave the source in place until its deletion or archiving is approved.
