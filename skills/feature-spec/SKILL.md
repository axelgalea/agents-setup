---
name: feature-spec
description: "Create, refine, or audit a professional feature specification and requirements document (PRD / functional and UI spec) from rough notes, prompts, or repository context. Use when defining proposed features, critical user journeys (CUJs), wireflows, 5-state UI contracts, functional and non-functional requirements, and Given/When/Then acceptance criteria for stakeholder or engineering sign-off. Do not use for as-built codebase documentation, implementation task plans, or writing application code."
---

# Feature Specification

## 1. Mode Routing and Target Resolution

1. **Select mode:**
   - **Audit:** User asks to review, validate, or audit an existing spec file. Run Section 4 static check + semantic review against `references/spec-template.md` Section E; do not modify files.
   - **Refine:** User provides an existing spec path to update or expand. Read the target file first, run Section 2 only for new blocking gaps, and update in place.
   - **Create:** User provides rough notes, a prompt, or a feature idea. Resolve output path to `docs/specs/<feature-slug>.md` (English) or `docs/requerimientos/<feature-slug>.md` (Spanish) using a lowercase ASCII kebab-case slug, unless the repository uses an existing specs directory or the user specifies a path. If the target file already exists, ask before overwriting.

2. **Lightweight read-only grounding (when inside a workspace):**
   - Inspect existing docs, style conventions, domain glossary, auth roles/permissions, core entities, and UI patterns via file-reading tools.
   - Treat codebase findings strictly as current-system baselines and constraints; never describe unbuilt proposals as implemented and never modify application source code.

## 2. Guided Clarification Gate

Check whether the input defines: (1) problem, outcome, and non-goals; (2) actors and permissions; (3) Critical User Journeys (`CUJ-*`); (4) UI surfaces, validations, and states; (5) data, integration, and operational constraints.

- **If blocking gaps exist (or input lacks core context):** Pause once before writing files. Ask 3 to 7 concise, numbered questions grouped by topic. For each question state:
  - Impact on the spec (one short clause).
  - **Recommended:** Best default option grounded in UX best practices and workspace context.
  - **Alternatives:** 1 to 2 brief options (note that the user can reply `"use recommended"` to accept all defaults).
- **If complete (or after user replies):** Proceed to Section 3. Record remaining non-blocking unknowns in Section 9 (Open Decisions) rather than asking a second round of questions.

## 3. Authoring Rules

Read `references/spec-template.md` (via skill resource reader or local path relative to this `SKILL.md`) before drafting, and enforce:

- **CUJ-to-UI traceability:** Trace every screen (`SCR-*`), field, and requirement (`FR-*` / `RF-*`) to a `CUJ-*` step; cut or flag orphan scope.
- **Wireflow + 5-State UI Contracts:** Model screen transitions with a `Mermaid flowchart` wireflow (never ASCII box wireframes) and specify every `SCR-*` with an Action Hierarchy table, Field/Validation matrix, and full 5-State UI Matrix (`Default / Populated`, `Empty`, `Loading`, `Error`, `Disabled / Unauthorized`).
- **Testable acceptance criteria:** Pair every `FR-*` / `RF-*` with `Given / When / Then` (or `Dado / Cuando / Entonces`) scenarios covering happy path, validation failure, and unauthorized access.
- **Export cleanliness:** Use ASCII hyphens (never em/en-dashes), plain-text equivalents below every Mermaid diagram, and a formal Sign-Off table.

## 4. Validation and Handover

1. Ensure parent directories exist (`mkdir -p`) and write the specification file.
2. When a shell tool and `node` are available, locate `scripts/check-spec.js` relative to this `SKILL.md` and run:

   ```sh
   node <skill-dir>/scripts/check-spec.js <target-doc-path>
   ```

   Fix all reported errors (max 2 fix iterations) before finishing. If shell or `node` is unavailable, self-audit against `references/spec-template.md` Section F.
3. Return a concise handover with the clickable document path, validation result, and high-impact Open Decisions requiring sign-off.
