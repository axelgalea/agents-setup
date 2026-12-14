# System documentation and multi-module migration template

Use this reference when documenting a whole software system, maintaining transversal documentation, or coordinating a multi-module documentation effort.

## Document boundaries (avoid duplication)

Keep each fact in exactly one place and link across documents:

| Document layer | Typical location | What it owns | What it must NOT duplicate |
| --- | --- | --- | --- |
| System architecture | `docs/sistema/arquitectura.md` or `docs/architecture/architecture.md` | 12 arc42 sections: goals, constraints, system context, building blocks (level 1), cross-cutting concepts, runtime scenarios, deployment view, quality scenarios, ADR index, system-wide risks | File inventories, full endpoint catalogs, detailed module business rules |
| Transversal docs | `docs/sistema/` or `docs/system/` | Product overview, cross-system security and provider data map, reliability and SRE operations, deployment and environment config, testing and release lifecycle, engineering onboarding | Per-module schemas, per-module state machines, per-module rules |
| Module docs | `docs/modulos/<module>.md` or `docs/modules/<module>.md` | Business rules (`RN-<MOD>-nn`), module context (arc42 level 2), module flows, data model, contracts, internals, handover invariants, traceability | General auth architecture, global deployment topology, shared coding standards |
| Decisions (ADRs) | `docs/decisiones/NNNN-*.md` or `docs/decisions/NNNN-*.md` | Context, evaluated alternatives, chosen decision, trade-offs, and revisit triggers | Full implementation guides |

## System architecture (12 sections of arc42)

Build `arquitectura.md` (or `architecture.md`) around the 12 standard arc42 sections. Include a short header stating the reviewed commit SHA, review date, exact scope (which apps/packages are included and which are excluded), and links to module docs and ADRs.

1. **Introduction and goals.** System purpose and functional scope (2 to 3 paragraphs, linking product overview), top 3 to 5 quality goals with concrete architectural meaning (not marketing claims), and stakeholders with their real needs.
2. **Architecture constraints.** Technical, organizational, regulatory, and convention constraints with their source (for example `AGENTS.md`, runtime config, compliance scope) and concrete architectural consequence.
3. **Context and scope.**
   - Business context: C4-style `flowchart` showing the system as a single box surrounded by human actors and external systems, with labeled data exchanges. Do not draw internal databases here.
   - Technical context: protocols, authentication boundaries, payload types, and external adapters.
4. **Solution strategy.** High-level technology and structural decisions that shape the system (runtime, data store, contract-first APIs, state management, integration isolation), linking ADRs where deeper trade-offs live.
5. **Building block view.**
   - Level 1 (white box of the system): containers and major modules with a C4-style diagram and a uniform black-box table (Block, Responsibility, Key interfaces, Link to module doc).
   - Level 2: only open cross-cutting or shared core blocks here. Delegate domain modules to their own module documents.
6. **Runtime view.** Only 3 to 5 architecturally significant cross-module scenarios (for example authenticated request lifecycle, main end-to-end data ingestion pipeline, background job execution, external provider failure recovery). Use `sequenceDiagram` with plain-text equivalents.
7. **Deployment view.** Infrastructure topology, runtime environments (local, QA/staging, production), reverse proxies, file storage, database connectivity, and single-instance vs multi-instance realities. Mark uninspected production or QA details explicitly as `Pending confirmation`.
8. **Cross-cutting concepts.** Mechanisms shared across modules, documented once: authentication and authorization, domain error handling and HTTP mapping, transactional boundaries, caching, scheduling/timezones, logging/telemetry, personal/sensitive data separation, and testing conventions.
9. **Architecture decisions.** Index table linking ADRs in `docs/decisiones/` (ID, title, scope, status) plus any system-level decisions recorded directly here. Never duplicate full ADR bodies.
10. **Quality requirements.** Quality tree and concrete, testable quality scenarios (stimulus, system response, measurable criterion) tied to the goals in Section 1. Separate observed behavior from unverified targets.
11. **Risks and technical debt.** System-wide risks, operational bottlenecks, scaling limits, and open architectural debt with concrete impact and mitigation status.
12. **Glossary.** Domain and system terms shared across modules so every module document uses one name per concept.

## Transversal engineering handover docs

When asked to document a full system for an incoming software engineering team, create only the transversal documents that match the user's scope and the repository's real complexity. Every unverified operational fact must be marked `Pending confirmation` with a clear owner/question instead of guessed.

- **Product and domain overview.** What the system does, user roles, main workflows, and links to module docs.
- **Security and data boundaries.** Authentication/session lifecycle, public vs private attack surface, secrets inventory (variable names only, never values), external provider data-flow table, and compliance controls.
- **Reliability and operations (SRE view).** Failure matrix by dependency, backup and restore posture, monitoring/alerting hooks, scaling limits, and continuity notes.
- **Interfaces and deployment.** Environment variable catalog (derived from `.env.example` and config loaders), build/migrate/deploy steps, rollback notes, and external integration contracts.
- **Testing and change lifecycle.** Test pyramid, exact commands by package, database/service prerequisites, CI/PR checks, and documentation maintenance rules (which changes require updating which docs).
- **Developer onboarding ("Working in this repo").** Prerequisites, local setup, package graph, how to add a new endpoint/module/migration following repo conventions, and common pitfalls.

## Multi-module migration workflow

Use this workflow when migrating several legacy specs or documenting a codebase module by module.

### 1. Initial inventory and recommendation

Present a compact table to the user before drafting:

| Module | Legacy sources | Estimated size | Why prioritize (risk, sensitivity, dependencies) | Status |
| --- | --- | --- | --- | --- |

Recommend one next module and wait for agreement on scope. Prefer closing one module completely before starting another, unless the user explicitly approves a parallel batch.

### 2. Progress ledger

If the repository has a progress file (such as `docs/progreso-documentacion.md`), maintain it concisely across sessions:

- Closed modules (approved, legacy sources retired, commits recorded when made).
- Module currently in progress (draft path, line/rule/diagram counts, test run summary, open user decisions).
- Settled user decisions (short bullet list so future sessions never re-ask settled questions).
- Remaining pending modules.

### 3. Retirement checklist (only after explicit user approval)

Never execute this checklist until the user explicitly approves the module document.

1. Confirm the new document's front matter status and review date match the approved state (remove draft caveats only when human review is confirmed).
2. Search the entire repository for links or mentions pointing to the legacy spec or old module doc (using `rg` across `docs/`, `specs/`, `AGENTS.md`, `README.md`, and code comments if applicable).
3. Remove the retired legacy spec and any duplicated old module summary.
4. Update every inbound link to point to the new module document.
5. Check `docs/sistema/arquitectura.md` or indexes (such as `specs/index.md` or `docs/sistema/README.md`) to ensure navigation reflects the migration without duplicating rules.
6. Run the repository formatter and linter (`fmt`, `lint`, or `docs:check`) and report all modified and deleted paths before asking whether to commit.
