# Diagrams and Architecture Decision Records

## Mermaid diagrams

Draw only diagrams that clarify structure, interactions, data relationships, or state transitions faster than prose. One diagram conveys one idea.

### Allowed diagram types

| Purpose | Mermaid type | Guidance |
| --- | --- | --- |
| Context and internal components | `flowchart LR` or `flowchart TD` | Apply C4 notation conventions. Never use `C4Component` or `C4Context`. |
| Interactions and failure flows | `sequenceDiagram` | Split into two diagrams if a sequence exceeds about 10 to 12 messages. |
| Data model | `erDiagram` | Show module-owned entities and real cardinalities verified against migrations or schema code. |
| Lifecycles | `stateDiagram-v2` | Show only real states and transitions enforced in code. |

### Mandatory elements on every diagram

1. **Title** inside Mermaid YAML front matter (`title: "<Diagram type>: <scope>"`).
2. **Element type and technology** in context and component nodes (`id["Name<br/>[Module: Effect server and React web]"]`).
3. **Specific unidirectional arrow labels** stating what data or command crosses and by what protocol. Never label an arrow just "uses".
4. **Legend** in one line directly below the diagram whenever colors, borders, or shapes carry meaning.
5. **Plain-text equivalent** in 2 to 4 sentences below the legend so the diagram remains readable for screen readers and for Word or PDF exports that do not render Mermaid.
6. **Code-aligned names.** Node, entity, and state names must match the real names in code.
7. **Size cap.** Aim for at most 10 to 12 nodes or messages per diagram.

### Reference C4-on-flowchart pattern

````markdown
```mermaid
---
title: "Context diagram: <module name>"
---
flowchart LR
    user["Authenticated user<br/>[Actor: authorized role]"]
    mod["Target module<br/>[Module: server service and web UI]"]
    sibling["Sibling module<br/>[Module: owned domain data]"]
    ext["External provider<br/>[External system: HTTPS API]"]

    user -->|"Submits request over HTTP"| mod
    mod -->|"Calls provider over HTTPS"| ext
    mod -->|"Persists record in transaction"| sibling

    classDef actor fill:#e8f1fb,stroke:#1f4e79,color:#000
    classDef module fill:#dff3e4,stroke:#2e7d32,color:#000
    classDef external fill:#f2f2f2,stroke:#666,stroke-dasharray: 4 3,color:#000
    class user actor
    class mod,sibling module
    class ext external
```

Legend (C4 notation): blue boxes are actors, green boxes are internal modules, and dashed gray boxes are external systems. Each arrow names the payload and protocol.

Text equivalent: the authenticated user calls the target module over HTTP. The target module calls the external provider over HTTPS and persists related records in the sibling module inside the same transaction.
````

### Common Mermaid syntax pitfalls (prevent while writing)

- Always double-quote `flowchart` node labels and edge labels that contain parentheses, brackets, colons, slashes, or punctuation (`id["Service (RPC)"]`, `A -->|"POST /orders (JSON)"| B`).
- Avoid raw HTML tags other than `<br/>` inside quoted labels.
- In `erDiagram`, keep attribute types to single tokens without spaces or hyphens (for example `varchar`, `uuid`, `timestamptz`, `jsonb`), avoid colons inside comments, and quote relationship labels.
- In `stateDiagram-v2`, use simple alphanumeric state IDs with aliases (`state "Pending review" as pending_review`) and avoid unescaped colons inside transition labels.
- In `sequenceDiagram`, declare participants with explicit aliases (`participant S as Server`) when names have spaces or symbols.
- Keep Mermaid YAML front matter (`--- title: "..." ---`) quoted so colons inside titles never break YAML parsing.

### Three-tier Mermaid validation

Never install packages or add dependencies to the target project to validate Mermaid.

1. **Tier 1. Prevention during drafting.** Apply the syntax rules above in every Writer brief.
2. **Tier 2. Zero-dependency static check (always run).** During review, inspect every `mermaid` fence (manually or with a short offline script) for:
   - Balanced code fences and valid diagram header (`flowchart`, `sequenceDiagram`, `erDiagram`, `stateDiagram-v2`; zero `C4Component` blocks).
   - Quoted `title:` front matter on every block.
   - No unquoted parentheses, brackets, or pipes in `flowchart` node definitions.
   - Legend and plain-text equivalent present immediately after the fence.
   - Every node, entity, and state verified against real code.
3. **Tier 3. Parser or `mermaid-cli` validation (opportunistic, not mandatory).**
   - If the repository already has a validator script (such as `docs:check`) or `mmdc` installed locally in `PATH`, run it against the document.
   - If neither is installed, do not block the workflow downloading Chromium unless the user explicitly asks for rendered validation or the document has many complex diagrams destined for automated export. When running `mermaid-cli` on request, run it strictly in a temporary directory outside the repo and clean it up afterward.
   - Always report honestly in the closing summary which tier ran (for example "Mermaid diagrams passed static syntax check; no Mermaid renderer ran in this environment" vs "All N Mermaid diagrams validated with `mmdc`").

## Architecture Decision Records (ADRs)

ADRs live in a single decisions folder (for example `docs/decisiones/` or `docs/decisions/`) with global zero-padded sequential numbering (`0001-short-slug.md`, `0002-short-slug.md`).

### When to propose an ADR

Propose an ADR only when a choice has real alternatives, meaningful trade-offs, and long-term impact on maintainers:

- Technology, protocol, or storage choice.
- Data retention, consistency, concurrency, or security boundary compromise.
- Intentional decision not to build something (for example declining application-level encryption or declining automatic recalculation).

Do not create an ADR for:

- Routine business rules without architectural alternatives.
- Standard conventions already documented in `AGENTS.md` or `conventions.md`.

Always propose ADR candidates to the user first (listing title, scope, alternatives, and why it matters) and wait for selection before writing the files.

### Minimal MADR template

Translate headings and front matter labels to the repository's documentation language when writing an ADR. Never invent historical rationale or decision dates: write `not recorded in repo` (or `no consta`) when git history does not prove why a past choice was made.

```markdown
---
status: proposed # proposed | accepted | accepted-pending-implementation | superseded
date: YYYY-MM-DD
decision-date: not recorded in repo # or YYYY-MM-DD if known
decision-makers: not recorded in repo # or real names/roles if confirmed
---

# NNNN. Short imperative title of the decision

## Context and problem

Two to four concrete sentences describing the technical or product tension that forced a choice.

## Decision drivers

- Concrete constraint, invariant, or risk that shapes the choice.
- Second driver.

## Options considered

- **Option A (chosen).** What it does in one or two sentences.
- **Option B.** Real alternative and why it was not chosen (or state explicitly if it is listed only for contrast because the repo does not record prior evaluation).

## Decision and rationale

State the chosen option clearly. If the original team rationale is missing from the repository, say so explicitly and note that consequences below are inferred from code.

## Consequences

- **Positive.** Concrete benefit verified in code or operations.
- **Negative.** Concrete trade-off, edge case, or operational cost accepted.
- **Revisit trigger.** Specific condition that would justify reopening this decision (for example moving from one server instance to multiple replicas, or a third-party API change).

## Links

- Rules: `RN-<MOD>-nn` in [module doc](../modulos/<module>.md).
- Code: `path/to/file.ts`.
- Tests: `path/to/file.test.ts`.
```
