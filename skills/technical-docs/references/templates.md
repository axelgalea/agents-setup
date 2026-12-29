# Documentation templates, writing standards, diagrams, and ADRs

Use the section matching your assigned task. Adapt headings and labels to the repository's target language and existing approved pilot documents. Omit inapplicable sections with one honest sentence instead of filler.

---

## A. Engineering writing standards (when repo has no style guide)

Follow the repository's style guide (`AGENTS.md`) first. Otherwise enforce:

- **Inverted pyramid:** Put scope, summary, and contracts up front; push deep internals and debt toward the end.
- **Link, never copy:** Link contracts, schemas, migrations, and ADRs instead of pasting volatile definitions.
- **Active voice, present tense:** Name the actor ("the handler rejects expired tokens", not "expired tokens are rejected").
- **One term per concept:** Reuse canonical code names consistently; expand acronyms on first use.
- **Tables with discipline:** Use tables for 3+ parallel attributes; introduce with a complete sentence; avoid single-row tables.
- **Clean structure:** Single H1, sentence-case headings, no skipped levels, descriptive links (never "click here").
- **Timeless phrasing:** Never use "new", "recently", "currently", or "soon" without anchoring to a date or commit SHA.
- **Citations and examples:** Cite `path:line (symbol)`. Use synthetic examples only, never real PII, tokens, or secrets.

---

## B. Module documentation template

Target: `docs/modulos/<module>.md` or `docs/modules/<module>.md`.

### Front matter, opening, and acronyms

```yaml
---
status: draft # match repo convention: draft / borrador / reviewed / active
reviewed: YYYY-MM-DD
commit: <short-sha>
uncommitted-changes: no # or "yes: <affected areas>"
legacy-spec: none # brief note if migrating/retiring a legacy spec
adr: ../decisions/ # path to repo ADR directory
---
```

Immediately under `# <Module name>`:
- Two sentences stating document ownership (single source of truth for business rules and verified technical design), status, review date, base commit, and whether uncommitted changes are reflected.
- Path shorthands (optional, defined once, unambiguously resolvable from repo root).
- **Acronyms and terms** table before Section 1 when domain, clinical, legal, or protocol acronyms exist (state explicitly if a legacy acronym is unexpanded in repo; never guess).

### Profile selector

- **Compact profile (<15 source files, low risk, no regulated data or complex state machines):** Include only Front matter + Acronyms (if needed) + Sections **1, 2, 3, 4, 6, 8, 9, 11, 14, 15** (folding any brief flows, security notes, or limitations into Sections 4, 9, or 15).
- **Full profile (standard, medium/large, or regulated modules):** Use all 15 sections below.

### The 15 sections

1. **Purpose, scope, and concerns.** Problem solved and audience; optional "In plain words" bullets for complex UX; **In scope** (verified capabilities + compact UX workflow table if multiple); **Out of scope** (explicit sibling module owners); **Reviewed sources** (grouped real paths); **Concern-to-section map** table.
2. **Module context (black box).** What the module owns and depends on without sibling internals. One C4-style `flowchart` (actors, module, siblings, external systems), one black-box table (`Element | Responsibility | Offered interface | Consumed interface`), and links to sibling docs and `arquitectura.md`.
3. **Actors and real permissions.** Real authz model (guards, policies, middleware, API keys, public tokens, rate limits, admin bypasses). Role-by-action matrix (`Actor | Action | Required permission/credential | Endpoint/tool`) verified against handlers and client guards. Separate default seed grants from hard system limits.
4. **Business rules.** Stable self-contained IDs (`RN-<MOD>-01` or `BR-<MOD>-01`; unambiguous 3-letter code like `CDI`, not `CI`). Group under subdomain H3s. Each rule: concise, falsifiable statement in active present tense + `path:line (symbol)`. Never reuse retired IDs (mark retired with date + reason). Never reference old spec numbers.
5. **Architecturally significant flows.** Happy path, critical failure/recovery, and external integrations only (skip trivial CRUD). Use `sequenceDiagram` (split above ~10 to 12 messages) or `flowchart` for branching, followed by concrete verified edge cases.
6. **Data model.** `erDiagram` of module-owned entities and real cardinalities (reference sibling FKs without duplicating sibling schemas). List DB-enforced invariants (unique, partial indexes, checks, FK actions, soft-delete). Brief field dictionary for non-obvious fields, enums, or JSON only; link schema and migration files instead of copying SQL DDL.
7. **Lifecycles.** `stateDiagram-v2` per entity with a real state machine in code. State triggers, preconditions, and illegal-transition guards. If none, write one sentence and skip diagram.
8. **Contracts and interfaces.** Every external boundary (HTTP, RPC, events/webhooks, queues, MCP tools, CLI). Link authoritative contract file. Table: `Method/Operation | Authz | Key input constraints | Output guarantees | Primary error tags/codes`. Must match Section 3 and real handlers 1:1.
9. **Internal components and engineering handover (white box).**
   - Internal C4-style `flowchart` (handlers, domain, services, repos, jobs, UI) with tech labels.
   - **Where to start reading:** Ordered 4 to 6 file reading path (entry to domain to persistence to UI).
   - **Component breakdown:** Modules/files with one-line roles (omit tiny helpers).
   - **Load-bearing invariants and sharp edges:** Transaction boundaries, locking order, cache invalidation, timezones, single-instance assumptions, idempotency, soft-delete filters, contract/UI coupling.
   - **Safe-change checklist:** Concrete files that must move together when changing a rule, endpoint, state, or entity (including this doc's `reviewed` date).
10. **Sensitive data, security, and quality attributes.** Adapt depth to real data risk: sensitive data inventory (input vs stored vs UI vs third-party); third-party boundaries (exact fields sent, auth, legal/contractual status; mark `Pending confirmation` if absent in git, never invent legal claims); quality controls (ISO/IEC 25010 if used by repo, else relevant attributes); retention, logging, and confirmation that secrets/PII stay out of logs and errors.
11. **Errors, integrations, and operations.** Typed errors table (`Tag | Status | Trigger` + unexpected defect behavior); external failure matrix (`Integration | Purpose | Failure behavior [fail-open/closed, timeout, retry, rollback] | Recovery path`); config/env table (derived from `.env.example` and `Config` code only, never read `.env` secrets, with defaults and missing/invalid behavior); background jobs (schedules + explicit timezone, idempotency) and observability hooks.
12. **Decisions.** ADR link table (`ADR | Scope & RN IDs | Status`); local rules without ADR; unconfirmed ADR candidates observed in code; resolved product decisions table with implementation status.
13. **Assumptions, limitations, and technical debt.** Runtime/business assumptions; numbered limitations (`L1`, `L2`, ...) with failure mode, likelihood, and fix cost; concrete verifiable technical debt (no fake timelines).
14. **Traceability and verification.** Exact test commands + prerequisites (DB, env, mocks, offline vs skipped); **Last verification run** copied faithfully from `test-run.txt` (date, command, env, pass/fail/skip, or explicit "not executed"); **Traceability matrix** (`Rule ID | Code | Test or "No test" | Evidence`) covering 100% of Section 4 rules.
15. **Closing.** Actionable only (never an edit changelog): open legacy discrepancies (`H1..`, self-contained without old spec numbers); open security/data findings (`S1..`, separating verified facts from pending reviews); pending actions table (`P1.. | Item | Owner | Next step`); proposals for `arquitectura.md` (without editing it directly); `Approved by: pending`.

### Never include in module docs

Old-to-new spec rule mapping tables; "see rule N of old spec"; full copies of TS/Zod/Effect schemas or SQL `CREATE TABLE`; revision logs; unrun tests claimed as passing; unanchored temporal words; real PII or secrets.

---

## C. System documentation and multi-module migration

### Document boundaries

| Layer | Typical path | Owns | Must NOT duplicate |
| --- | --- | --- | --- |
| System architecture | `docs/sistema/arquitectura.md` | 12 arc42 sections, context, L1 blocks, cross-cutting concepts, ADR index, system risks | File inventories, full endpoint catalogs, module business rules |
| Transversal docs | `docs/sistema/` | Product overview, security/provider map, SRE/ops, deploy/env, test/release lifecycle, onboarding | Per-module schemas, state machines, module rules |
| Module docs | `docs/modulos/<module>.md` | Business rules (`RN-*`), L2 context, flows, data, contracts, internals, traceability | Global auth design, global deployment, repo standards |
| ADRs | `docs/decisiones/NNNN-*.md` | Context, alternatives, decision, consequences, revisit triggers | Implementation guides |

### System architecture (12 arc42 sections)

Include header with reviewed commit SHA, date, exact included/excluded scope, and links to module docs + ADRs:

1. **Introduction and goals:** Purpose (2 to 3 paragraphs), top 3 to 5 measurable quality goals, stakeholders.
2. **Architecture constraints:** Technical, organizational, regulatory, and convention constraints with source and consequence.
3. **Context and scope:** Business context (C4 `flowchart`, system as one box, actors + external systems, no internal DBs) + Technical context (protocols, auth boundaries, payloads, adapters).
4. **Solution strategy:** Core tech/structural choices linking ADRs.
5. **Building block view:** L1 white box (C4 diagram + `Block | Responsibility | Key interfaces | Module doc link`). Open L2 only for shared/cross-cutting core; delegate domain modules to their own docs.
6. **Runtime view:** 3 to 5 cross-module scenarios (`sequenceDiagram`, for example auth request, main pipeline, job, provider failure recovery).
7. **Deployment view:** Topology, environments (local/QA/prod), proxies, storage, DB, single vs multi-instance. Mark uninspected prod/QA facts `Pending confirmation`.
8. **Cross-cutting concepts:** Authn/authz, error/HTTP mapping, transactions, caching, scheduling/timezones, logging/telemetry, sensitive data separation, testing conventions.
9. **Architecture decisions:** Index table linking `docs/decisiones/` + system-level calls (never copy ADR bodies).
10. **Quality requirements:** Quality tree + testable scenarios (stimulus, response, measure); separate observed vs target.
11. **Risks and technical debt:** System-wide risks, scaling limits, bottlenecks, mitigation status.
12. **Glossary:** Canonical cross-module terms.

### Transversal docs (create only when in scope; mark unverified ops `Pending confirmation`)

- **Product and domain overview:** Purpose, roles, main workflows, module links.
- **Security and data boundaries:** Session/auth lifecycle, public vs private surface, secret variable names (never values), third-party data map, compliance controls.
- **Reliability and operations (SRE):** Dependency failure matrix, backup/restore, alerting hooks, scaling limits.
- **Interfaces and deployment:** Env catalog (from `.env.schema` / config loaders), build/migrate/deploy/rollback, external contracts.
- **Testing and change lifecycle:** Test pyramid, commands by package, prerequisites, CI/PR checks, doc-update triggers.
- **Developer onboarding:** Prerequisites, local setup, package graph, how to add an endpoint/module/migration, common pitfalls.

### Multi-module migration and retirement

- **Inventory table:** `Module | Legacy sources | Size | Priority rationale | Status`.
- **Progress ledger (concise):** Closed modules (with commits), current in-progress draft (counts, tests, open decisions), settled user decisions (never re-ask), remaining pending modules.
- **Retirement checklist (execute ONLY after explicit user approval):**
  1. Set approved front matter status and review date.
  2. `rg` the entire repo (`docs/`, `specs/`, `AGENTS.md`, `README.md`, code comments) for inbound links and mentions to legacy specs.
  3. Delete retired legacy specs and duplicated old summaries.
  4. Retarget all inbound links to the new module doc.
  5. Update indexes (`arquitectura.md`, `README.md`, `specs/index.md`) without duplicating rules.
  6. Run repo `fmt`/`lint`/`docs:check`, report all changed/deleted paths, and ask before committing.

---

## D. Mermaid diagrams and ADRs

### Allowed Mermaid types and mandatory rules

| Purpose | Type | Rules |
| --- | --- | --- |
| Context and internals | `flowchart LR` / `TD` | C4 conventions. **Never** `C4Component` or `C4Context`. |
| Interactions and failures | `sequenceDiagram` | Split if >10 to 12 messages. Declare explicit aliases (`participant S as Server`). |
| Data model | `erDiagram` | Real schema cardinalities; single-token types (`varchar`, `uuid`, `timestamptz`, `jsonb`); quote relation labels; no colons in comments. |
| Lifecycles | `stateDiagram-v2` | Real enforced states/transitions; alphanumeric IDs with aliases (`state "Pending" as pending`); no unescaped colons in labels. |

Every diagram requires:
1. Quoted YAML front matter title (`---\ntitle: "<Type>: <scope>"\n---`).
2. Node `[Type: tech]` in context/component flowcharts (`mod["Orders<br/>[Module: Effect server + React]"]`).
3. Specific unidirectional arrow labels naming payload + protocol (never `"uses"`).
4. **Syntax safety:** Double-quote all `flowchart` node/edge labels containing `()[]{}:/` or punctuation; allow only `<br/>` as HTML.
5. **Size cap:** <=10 to 12 nodes or messages. Code-aligned names.
6. **Legend** (1 line directly below fence) whenever colors, borders, or shapes carry meaning.
7. **Plain-text equivalent:** Required (2 to 4 sentences) below context, component, and sequence diagrams (and whenever Word/PDF export is expected). For simple `erDiagram` or `stateDiagram-v2` already accompanied by an adjacent table, a 1-sentence summary suffices.

### Reference C4-on-flowchart pattern

````markdown
```mermaid
---
title: "Context diagram: <module>"
---
flowchart LR
    user["Authenticated user<br/>[Actor: authorized role]"]
    mod["Target module<br/>[Module: server + web UI]"]
    sibling["Sibling module<br/>[Module: domain data]"]
    ext["External provider<br/>[External system: HTTPS API]"]

    user -->|"Submits command over HTTP"| mod
    mod -->|"Calls API over HTTPS"| ext
    mod -->|"Persists record in DB tx"| sibling

    classDef actor fill:#e8f1fb,stroke:#1f4e79,color:#000
    classDef module fill:#dff3e4,stroke:#2e7d32,color:#000
    classDef external fill:#f2f2f2,stroke:#666,stroke-dasharray: 4 3,color:#000
    class user actor
    class mod,sibling module
    class ext external
```

Legend (C4): blue = actors, green = internal modules, dashed gray = external systems.
Text equivalent: Authenticated users submit commands over HTTP to the target module, which calls the external provider over HTTPS and persists related records in the sibling module within one transaction.
````

### Three-tier Mermaid validation (never install project dependencies)

1. **Tier 1 (Drafting):** Apply syntax rules above while writing.
2. **Tier 2 (Automated static gate, always run):** Executed pre-review by `$HOME/.agents/scripts/check-doc.mjs`.
3. **Tier 3 (Opportunistic renderer):** Run repo `docs:check` or local `mmdc` only if already in `PATH` or explicitly requested (if using `mmdc`, run in `/tmp` and clean up). Report honestly in handover which tier ran.

### ADRs (global sequential `NNNN-short-slug.md` in repo decisions dir)

- **Propose** only for choices with real alternatives, trade-offs, and long-term impact (tech/protocol/storage, retention/consistency/concurrency/security compromises, intentional non-features). **Skip** routine business rules and conventions already in `AGENTS.md`.
- Always present candidates (title, scope, alternatives, impact) and **wait for user selection** before writing ADR files.
- Never invent historical rationale or dates: write `not recorded in repo` (or localized equivalent).

```markdown
---
status: proposed # proposed | accepted | accepted-pending-implementation | superseded
date: YYYY-MM-DD
decision-date: not recorded in repo
decision-makers: not recorded in repo
---

# NNNN. Short imperative title

## Context and problem
2-4 sentences stating the technical or product tension forcing a choice.

## Decision drivers
- Concrete constraint, invariant, or risk.

## Options considered
- **Option A (chosen).** Summary in 1-2 sentences.
- **Option B.** Alternative and why rejected (state explicitly if listed only for contrast).

## Decision and rationale
Chosen option. Note explicitly if original rationale is absent from repo and consequences are inferred from code.

## Consequences
- **Positive:** Verified benefit.
- **Negative:** Accepted trade-off or operational cost.
- **Revisit trigger:** Specific condition that justifies reopening.

## Links
- Rules: `RN-<MOD>-nn` in [module doc](../modulos/<module>.md) | Code: `path:line (symbol)` | Tests: `path`
```
