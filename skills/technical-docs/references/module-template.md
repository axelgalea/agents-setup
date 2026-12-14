# Module documentation template

Use this blueprint to write or migrate a single module document (for example `docs/modulos/<module>.md` or `docs/modules/<module>.md`). Adapt headings and labels to the repository's language and existing approved pilot documents. Omit any section that genuinely does not apply, leaving one sentence explaining why instead of adding filler.

Order sections in an inverted pyramid so an engineer can stop reading as soon as they have their answer.

## Front matter and header

Start every module document with YAML front matter followed by a single H1 title, a short status block, and path shorthands if the module spans many directories.

```yaml
---
status: draft # or borrador / reviewed / active (match repo convention)
reviewed: YYYY-MM-DD
commit: <short-sha>
uncommitted-changes: no # or "yes, list affected areas"
legacy-spec: none # brief historical note if a legacy spec was merged and retired
adr: ../decisions/ # path to the repository ADR folder
---
```

In the opening paragraphs immediately under the H1:

- State in two sentences what the document owns (source of truth for business rules and verified technical design).
- State the review status, review date, base commit, and whether uncommitted working-tree changes are included in the cited lines.
- Define path shorthands once if you abbreviate repeated prefixes (for example noting that `services/` starts at `apps/server/src/`). Every cited file must still resolve unambiguously from the repository root.

## Acronyms and terms

Include a concise table right before Section 1 when the module uses domain, clinical, legal, or protocol acronyms. Expand every acronym on its first use in prose as well. If the repository does not expand a legacy acronym, state that explicitly instead of guessing.

## The 15 sections

### 1. Purpose, scope, and concerns

- One short paragraph stating what problem the module solves and for whom.
- Optional "In plain words" bullet list for user-facing behavior when the module has complex end-user flows.
- **In scope (what it does).** Concrete capabilities verified in code, plus a compact user-facing capabilities table if the module exposes distinct user workflows.
- **Out of scope (what it does not do).** Explicit ownership boundaries, naming which sibling module owns each adjacent responsibility.
- **Reviewed sources.** Grouped list of real paths inspected (domain, API contracts, server/backend, client/frontend, migrations, seeds, tests, and any merged legacy docs).
- **Concern-to-section map.** Short table mapping reader questions (responsibility, permissions, business rules, flows, data, contracts, internals, sensitive data, decisions, limitations, verification) to section numbers.

### 2. Module context (black box)

- Explain what the module owns and which external systems or sibling modules it depends on, without exposing internal implementation details of other modules.
- Include one C4-style `flowchart` showing actors, this module, sibling modules, and external systems, with labeled unidirectional arrows naming payload and protocol, a legend, and a plain-text equivalent.
- Include a compact black-box table with columns: Element, Responsibility, Offered interface, Consumed interface.
- Link related modules and the system architecture document (`arquitectura.md` or `architecture.md`).

### 3. Actors and real permissions

- Describe the real authorization model enforced in code (route guards, policies, middleware, API keys, public tokens, rate limits, admin bypasses).
- Provide a role-by-action matrix verified directly against handlers, policies, and client navigation guards: Actor, Action, Required permission or credential, Endpoint or tool.
- Distinguish default seed assignments from hard system restrictions. If a default role cannot execute an action without a manual grant, state that explicitly.

### 4. Business rules

- Assign every rule a stable, self-contained identifier using the repository convention (for example `RN-<MOD>-01` in Spanish repos or `BR-<MOD>-01` in English repos). Choose an unambiguous 3-letter module code (for example `CDI` instead of `CI` to avoid confusion with continuous integration).
- Group rules under clear subdomain H3 headings.
- Write each rule as a concise, falsifiable statement in active voice and present tense, followed by the exact verified code references (`path:line`).
- Never reuse a retired rule ID. If a rule is retired, mark it retired with the date and reason.
- When migrating from a legacy spec, describe real behavior directly. Never write "see rule 16 of the old spec" or map old spec numbers to new rule IDs.

### 5. Architecturally significant flows

Document only flows that matter for architecture, risk, or onboarding: the primary happy path, critical failure and recovery paths, and external integrations. Do not draw a flow for trivial CRUD.

- Use `sequenceDiagram` for cross-component or external interactions (split if a diagram exceeds about 10 to 12 messages) or `flowchart` for branching decisions.
- Follow each diagram with a short plain-text equivalent and concrete edge cases verified in code.

### 6. Data model

- Include an `erDiagram` covering the entities owned by this module and their real cardinalities. Reference foreign keys to sibling-owned tables without re-documenting those tables' full schemas.
- State key invariants enforced by the database: unique constraints, partial indexes, check constraints, foreign key actions, and soft-delete semantics.
- Include a brief field dictionary only for non-obvious fields, encoded enums, JSON payloads, or computed values. Link the migration or schema files as the authoritative source instead of copying full SQL DDL.

### 7. Lifecycles

- Include a `stateDiagram-v2` for each entity that has a real state machine in code.
- For each transition, name what triggers it, what preconditions guard it, and what prevents illegal transitions.
- If the module has no meaningful state machines, state that in one sentence and skip the diagram.

### 8. Contracts and interfaces

Document every external boundary the module exposes: HTTP endpoints, RPC procedures, events/webhooks, queues, MCP tools, or CLI commands.

- Link the authoritative contract file (for example `@org/api` or OpenAPI definition) instead of copying full request/response schemas.
- Present a structured table with: Method and path (or operation name), Authorization, Key input constraints, Output guarantees, and Primary error tags/codes.
- Confirm every entry matches Section 3 permissions and the real handler registration.

### 9. Internal components and engineering handover (white box)

This section lets an incoming software engineer navigate, debug, and change the module safely on day one.

- **Component map.** One C4-style `flowchart` showing the internal layers (handlers/controllers, domain rules, services, repositories, jobs, UI modules) with technology labels and real responsibilities.
- **Where to start reading.** Ordered 4 to 6 file reading path from entry point to core domain logic to persistence and UI.
- **Component breakdown.** Concise list of backend, background workers, and frontend modules with real paths and one-line responsibilities. Do not list individual helper functions.
- **Load-bearing invariants and sharp edges.** Call out non-obvious constraints that cause silent bugs if violated: transaction boundaries, locking order, cache invalidation rules, timezone handling, single-instance assumptions, idempotency keys, soft-delete filters, or contract/UI coupling.
- **How to extend or change safely.** List the concrete files that must move together when changing a rule, endpoint, state, or entity (for example domain schema, API contract, migration, seeds, tests, and this document with its `reviewed` date).

### 10. Sensitive data, security, and quality attributes

Adapt depth to the module's real data risk.

- **Sensitive data inventory.** What personal, financial, credential, or health data enters, is stored, is displayed, or leaves to external providers. Distinguish user input, server-to-provider payloads, and UI-only displays.
- **External provider boundaries.** Exact fields sent to each third party, authentication mechanism, and whether legal or contractual authorization is verified or pending confirmation. Do not confuse the absence of a contract file in git with the absence of authorization, and do not invent legal conclusions.
- **Quality controls.** Organize verified controls and open gaps by ISO/IEC 25010 characteristics when the project uses them (functional suitability, performance efficiency, compatibility, usability, reliability, security, maintainability, portability), or by the quality attributes that actually matter to the module.
- **Retention, logging, and audit.** Exact retention/purge rules, what gets logged, and confirmation that secrets or sensitive identifiers are kept out of logs and error responses.

### 11. Errors, integrations, and operations

- **Typed errors.** Table of domain/API error tags, HTTP/status mappings, and exact trigger conditions, plus how unexpected infrastructure defects behave.
- **External integrations failure matrix.** Table with Integration, Purpose, Failure behavior (fail-open vs fail-closed, timeout, retry policy, transactional rollback vs partial save), and Recovery path (automatic job or manual intervention).
- **Configuration and environment variables.** Table of relevant config keys (never read or copy real `.env` secrets, inspect `.env.example` and `Config` code only), default values, and exact behavior when missing or invalid.
- **Background jobs and observability.** Schedules (including explicit timezone), idempotency behavior, health checks, and key logs/metrics/traces used to diagnose production issues.

### 12. Decisions

- Table linking accepted, proposed, or pending ADRs in the decisions folder: ADR link, Scope (with related rule IDs), Status. Do not copy long ADR rationale into the module doc.
- **Local rules without ADR.** Briefly list straightforward domain rules or repo-wide conventions that do not warrant an ADR.
- **Unconfirmed ADR candidates.** Design choices observed in code that have real alternatives and consequences, waiting for team confirmation before writing an ADR.
- **Resolved product decisions.** Short table of confirmed product calls and their implementation status in code.

### 13. Assumptions, limitations, and technical debt

- **Assumptions.** Explicit runtime, operational, or business assumptions the code relies on (for example single server instance, unverified user email, server clock timezone).
- **Limitations.** Numbered list (`L1`, `L2`, ...) stating concrete limitations or race conditions with real failure mode, likelihood, and what a fix would cost.
- **Technical debt.** Concrete, verifiable gaps (missing tests, untranslated text, unversioned consent copy, duplicate thresholds) without vague promises or invented timelines.

### 14. Traceability and verification

- **How to run tests.** Exact commands to run this module's tests from the right directory, plus prerequisites (database, environment variables, external mocks/stubs) and what runs offline versus what gets skipped.
- **Last verification run.** State the exact date, command, environment (for example with or without PostgreSQL), and pass/fail/skip counts. If tests were not executed in this session, say so explicitly.
- **Traceability matrix.** Table with columns: Rule ID, Code (`path:line`), Test (`path:line` or explicit "No test"), and Evidence (ADR, compliance control, or "None"). Every rule from Section 4 must appear in this table.

### 15. Closing

Keep the closing actionable for maintainers. Do not turn it into a changelog of document edits.

- **Open discrepancies (when migrating a legacy spec).** Numbered (`H1`, `H2`, ...) only for unresolved differences between prior behavior/expectations and verified code, described self-contained without relying on deleted spec numbers.
- **Open security or data findings.** Numbered (`S1`, `S2`, ...) when applicable, separating confirmed facts from items pending legal or operational review.
- **Pending actions.** Table with ID (`P1`, `P2`, ...), Pending item, Proposed owner, and Concrete next step.
- **Proposals for system architecture.** Short list of facts from this module that a maintainer may fold into `arquitectura.md` without editing it directly during module work.
- **Approval line.** `Approved by: pending` (or localized equivalent) until human sign-off.

## What must NOT appear

- Mapping tables from "old spec rule N" to "new rule ID", or phrases like "see rule 16 of the spec". Legacy specs are retired after approval.
- Full copies of TypeScript schemas, Zod/Effect definitions, or SQL `CREATE TABLE` blocks already defined in code.
- Edit-by-edit revision logs (git history provides that).
- Claims that tests pass based only on finding test files on disk.
- Temporal words that rot immediately ("new", "recently added", "soon", "currently") without anchoring them to a date or commit.
- Real personal data, credentials, tokens, or production secrets in examples.

## Large-module sharding protocol

Activate sharding when a module has roughly 25 or more relevant source files, spans multiple subdomains, or would push a single writer past ~150k tokens (to stay safely under the 200k session ceiling).

1. **Pre-scan and explore (up to 3 parallel Explorers).** The Coordinator runs local shell search (`rg` / file listing) to build the exact file manifest, then dispatches at most 3 read-only Explorers by area (for example domain + contracts, persistence + services/jobs, UI/routes + tests). Each Explorer writes a compact brief under 150 lines with `path:line` references to scratch.
2. **Lock the skeleton and `run-state.md`.** The Coordinator writes `skeleton.md` and a compact `run-state.md` ledger (capped under ~150 lines) fixing:
   - Exact section headings, slice ownership, and ordered task queue sized to 80k to 150k tokens per Writer.
   - Reserved disjoint `RN-<MOD>-nn` ranges per slice so writers never collide.
   - Shared acronym and canonical entity names.
   - Confirmed commit SHA and uncommitted-change note.
3. **Draft slices sequentially (1 Writer at a time).** Dispatch one fresh Writer per slice (using OpenCode-Go DeepSeek v4.1 Flash 1214 at `high` by default, or Hydrogen, Sonnet 5.5, or GPT 6.1 Sol `low`) in the order that best fits dependencies. Each Writer reads `run-state.md`, `skeleton.md`, its scoped Explorer brief, and only the exact files in its slice manifest, writes its temporary slice file, updates its row in `run-state.md` in place, and returns a 5-line receipt. Reorder remaining tasks if a slice uncovers new dependencies.
4. **Assemble and run zero-token static checks.** The Coordinator merges slices into the final document, deletes temporary slice files, and runs local checks before calling any Reviewer:
   - Rule ID uniqueness and contiguous numbering (or explicit retired markers).
   - 100% coverage of Section 4 rule IDs in Section 14 traceability.
   - Relative links, internal anchors, Mermaid static syntax, `fmt`, and `lint`.
5. **Review sequentially (1 Reviewer at a time).** If the assembled document plus cited code fits under ~150k tokens, run one sequential independent Reviewer pass covering factual accuracy and cross-section alignment (including Section 3 permissions vs Section 8 contracts). If larger, run sequential domain-group review passes (1 at a time) plus a brief cross-section check. Apply small fixes directly or via one `low`-effort Writer pass, and re-check only fixed Blockers.
6. **Split a section into a companion file only if it grows unwieldy** (for example a single deep reference appendix over 300 to 400 lines) and ask the user before creating extra files.
