# Feature Specification Template and Standards

Use this template when drafting or refining a feature specification. Adapt headings and labels to the target language (English or Spanish) and match repository conventions when present. Omit genuinely inapplicable subsections with one explicit sentence instead of filler.

---

## A. Writing and Export Standards

- **Dual-audience clarity:** Open with business goals, non-goals, and user journeys readable by non-technical stakeholders; follow with exact field rules, UI states, and `Given / When / Then` criteria actionable by engineering and QA.
- **Inverted pyramid:** Put outcomes, scope boundaries, and user journeys first; place edge cases, open decisions, and sign-off tables toward the end.
- **Active voice, present tense:** Specify exact actor and system behavior ("The system disables submission until all mandatory fields pass validation", not "Submission should be disabled").
- **One canonical term per concept:** Reuse consistent entity, role, and screen names throughout the document; expand acronyms on first use.
- **No ASCII wireframes:** Use Mermaid wireflows for navigation and structured tables for screen contracts so the document exports cleanly to PDF and DOCX.
- **No em-dashes or en-dashes:** Use ASCII hyphens (`-`), colons, or periods.
- **Zero unresolved placeholders:** Replace every `<placeholder>` and `TODO`/`TBD` before finishing; track genuine product unknowns in Section 9.

---

## B. Bilingual Section Map

| Section | English Heading | Spanish Heading |
| --- | --- | --- |
| 1 | `## 1. Context, Goals, Non-Goals, and Success Signals` | `## 1. Contexto, Objetivos, No-Objetivos y Señales de Éxito` |
| 2 | `## 2. Actors, Roles, and Permissions` | `## 2. Actores, Roles y Permisos` |
| 3 | `## 3. Critical User Journeys (CUJs)` | `## 3. Recorridos Críticos de Usuario (CUJs)` |
| 4 | `## 4. Proposed Interface and Interaction Specification` | `## 4. Interfaz Propuesta y Especificación de Interacción` |
| 5 | `## 5. Functional Requirements and Acceptance Criteria` | `## 5. Requisitos Funcionales y Criterios de Aceptación` |
| 6 | `## 6. Data, Integrations, and System Contracts` | `## 6. Datos, Integraciones y Contratos del Sistema` |
| 7 | `## 7. Non-Functional Requirements and Quality Expectations` | `## 7. Requisitos No Funcionales y Expectativas de Calidad` |
| 8 | `## 8. Edge Cases, Failure Modes, and Recovery` | `## 8. Casos Borde, Modos de Fallo y Recuperación` |
| 9 | `## 9. Open Decisions, Assumptions, and Risks` | `## 9. Decisiones Abiertas, Supuestos y Riesgos` |
| 10 | `## 10. Traceability Matrix and Sign-Off` | `## 10. Matriz de Trazabilidad y Aprobación` |

ID prefixes:
- **Critical User Journeys:** `CUJ-01`, `CUJ-02`, ...
- **Screens / Surfaces:** `SCR-01`, `SCR-02`, ...
- **Functional Requirements:** `FR-<MOD>-01` (English) or `RF-<MOD>-01` (Spanish), using an unambiguous 2-to-5 letter module code.
- **Non-Functional Requirements:** `NFR-<MOD>-01` (English) or `RNF-<MOD>-01` (Spanish).

---

## C. Specification Template

```markdown
---
title: "<Feature Name>"
status: draft # draft | borrador | in-review | en-revision | approved | aprobado
version: "0.1.0"
date: YYYY-MM-DD
author: "<Author or Team>"
owner: "<Product / Business Owner>"
target-release: "<Release / Milestone>"
---

# <Feature Name>

> **Executive Summary:** Two to four sentences explaining what this feature is, who it serves, the core problem it solves, and the expected operational or user outcome.

| Attribute | Value |
| --- | --- |
| **Status** | Draft |
| **Version / Date** | 0.1.0 - YYYY-MM-DD |
| **Product Owner** | <Owner Name / Role> |
| **Target Audience** | Stakeholders, Product, Design, Engineering, QA |

---

## 1. Context, Goals, Non-Goals, and Success Signals

### 1.1 Problem Statement and Background
Two to three concise paragraphs describing the current pain point, operational context, and why this capability is needed now.

### 1.2 Goals
- **G-01:** <Measurable product or operational goal>.
- **G-02:** <Measurable user experience or efficiency goal>.

### 1.3 Explicit Non-Goals (Out of Scope)
- **NG-01:** <Capability explicitly excluded from this release and why>.
- **NG-02:** <Adjacent workflow handled elsewhere or deferred>.

### 1.4 Success Signals
| Signal / Metric | Baseline | Target | Measurement Method |
| --- | --- | --- | --- |
| <Task completion rate> | <Current or N/A> | <Target %> | <Analytics / audit log> |
| <Processing turnaround time> | <Current duration> | <Target duration> | <Timestamps> |

---

## 2. Actors, Roles, and Permissions

### 2.1 Actor Profiles
- **<Actor / Role Name>:** <Who they are and their primary goal in this feature>.

### 2.2 Role-by-Capability Permission Matrix
| Capability / Action | <Role A> | <Role B> | <Role C> | Notes / Guard Conditions |
| --- | --- | --- | --- | --- |
| View list and details | Allowed | Allowed | Denied | Scoped to assigned unit |
| Create or edit draft | Allowed | Denied | Denied | Only while status is Draft |
| Approve or reject | Denied | Allowed | Denied | Requires dual-control check |

---

## 3. Critical User Journeys (CUJs)

Every screen, field, and functional requirement in this document must trace to at least one step below.

### CUJ-01: <Journey Name>
- **Primary Actor:** <Role>
- **User Goal:** <Concrete outcome the actor wants to achieve>
- **Entry Point:** <Navigation item, deep link, or trigger event>
- **Preconditions:** <Required auth state, existing data, or permissions>
- **Happy Path:**
  1. Actor opens `<Screen A>` and selects `<Primary Action>` (`FR-<MOD>-01`).
  2. System displays `<Screen B>` with pre-populated context defaults (`FR-<MOD>-02`).
  3. Actor completes required fields and submits (`FR-<MOD>-03`).
  4. System validates rules, persists the record, updates state to `<Target State>`, and shows confirmation feedback (`FR-<MOD>-04`).
- **Failure and Drop-Off Recovery:**
  - Validation failure: System highlights invalid fields inline without clearing entered values.
  - Network or server timeout: System preserves unsaved input and offers one-click retry.

---

## 4. Proposed Interface and Interaction Specification

### 4.1 Navigation Wireflow

```mermaid
---
title: "Wireflow: <Feature Name>"
---
flowchart LR
    entry["Entry Point<br/>[Route: /module]"]
    list["List View<br/>[Screen: SCR-01]"]
    form["Create or Edit Form<br/>[Screen: SCR-02]"]
    confirm["Confirmation Banner<br/>[Feedback: Toast + Status]"]
    err["Error Recovery<br/>[State: Inline / Retry]"]

    entry -->|"Opens module"| list
    list -->|"Clicks New Item"| form
    form -->|"Submits valid payload"| confirm
    form -->|"Validation or API fails"| err
    err -->|"Corrects or retries"| form
    confirm -->|"Returns to updated list"| list

    classDef screen fill:#e8f1fb,stroke:#1f4e79,color:#000
    classDef feedback fill:#dff3e4,stroke:#2e7d32,color:#000
    classDef error fill:#fdecea,stroke:#b71c1c,color:#000
    class entry,list,form screen
    class confirm feedback
    class err error
```

Legend: blue = interactive screens, green = confirmation state, red = error recovery path.
Text equivalent: Users enter from the module route into the List View (SCR-01), navigate to the Create or Edit Form (SCR-02), and either receive a confirmation banner returning to the updated list or enter an inline error recovery loop that preserves their input.

### 4.2 Screen / Surface Contracts

#### SCR-01: <Screen Name> (Serves `CUJ-01`)

**Surface Overview and Action Hierarchy**

| Aspect | Specification |
| --- | --- |
| **Route / Surface** | `<Route path, modal, or drawer>` |
| **Primary CTA** | `<Single primary button label and effect>` |
| **Core Content Zones** | <Header summary, filter bar, primary table/cards, detail drawer> |
| **Secondary Actions** | <Export, filter reset, view history> |

*(Optional for complex multi-panel workspaces only: add a 3-to-5 bullet spatial hierarchy list describing Top Header, Primary Left/Main Pane, and Contextual Right Drawer.)*

**Field and Validation Matrix**

| Field | Control Type | Required | Validation Rule and User-Facing Error Message |
| --- | --- | --- | --- |
| `<Field Name>` | Text / Select / Currency / Date | Yes / No | `<Exact rule>. Error: "<Exact user-facing message>"` |

**5-State UI Matrix**

| UI State | Trigger Condition | Expected Visual and Behavioral Response |
| --- | --- | --- |
| **Default / Populated** | Data loaded and user authorized | Displays records sorted by `<default sort>`, primary CTA enabled. |
| **Empty** | Zero records match default or active filter | Shows clear empty-state explanation and primary CTA (or "Clear filters" action). |
| **Loading** | Initial fetch or mutation in flight | Displays skeleton placeholders for initial load; disables submit button with spinner during save. |
| **Error** | Network failure or 5xx response | Shows non-destructive error banner with plain-language message and "Retry" button; preserves user input. |
| **Disabled / Unauthorized** | User lacks write role or record is locked | Hides or disables mutating actions with tooltip explaining why editing is restricted. |

---

## 5. Functional Requirements and Acceptance Criteria

### FR-<MOD>-01: <Requirement Title>
- **Traces to:** `CUJ-01` (Step 1), `SCR-01`
- **Priority:** Must
- **Description:** <Clear, testable statement in active present tense describing exact system behavior>.
- **Acceptance Criteria:**
  - **Given** <initial context and actor role>,
  - **When** <user action or system trigger>,
  - **Then** <observable UI, state, and data outcome>.
  - **Given** <invalid input or unauthorized condition>,
  - **When** <user attempts the action>,
  - **Then** <exact error message or access restriction>.

---

## 6. Data, Integrations, and System Contracts

### 6.1 Conceptual Data Entities
| Entity | Key Attributes | Lifecycle / Constraints |
| --- | --- | --- |
| `<EntityName>` | `id`, `status`, `amount`, `createdBy`, `createdAt` | `<Uniqueness, ownership, soft-delete, or audit rules>` |

### 6.2 External and System Boundaries
State "No external integrations required" if purely internal; otherwise specify:

| Boundary / Integration | Direction | Trigger | Payload / Data Exchanged | Failure Handling |
| --- | --- | --- | --- | --- |
| `<API / Webhook / Export>` | Outbound / Inbound | `<Event>` | `<Key fields>` | `<Timeout, retry, or user fallback>` |

---

## 7. Non-Functional Requirements and Quality Expectations

| ID | Category | Requirement and Measurable Target | Verification Method |
| --- | --- | --- | --- |
| `NFR-<MOD>-01` | Performance | Primary list and form interactions respond within `<Target, e.g., <= 500 ms p95>`. | Automated performance check |
| `NFR-<MOD>-02` | Security and Audit | Every state transition records actor ID, timestamp, and reason in an immutable audit trail. | Integration test and log inspection |
| `NFR-<MOD>-03` | Accessibility and Export | Keyboard navigable (WCAG 2.1 AA contrast) and clean PDF/DOCX print layout. | Manual keyboard and export check |

---

## 8. Edge Cases, Failure Modes, and Recovery

| Scenario | Trigger | Expected System and UI Behavior | Recovery Path |
| --- | --- | --- | --- |
| Concurrent edit conflict | Two actors submit updates to the same record | Second submission is rejected with conflict notice without overwriting newer data | User refreshes latest state and reapplies changes |
| Session expiration mid-form | Auth token expires before submit | System intercepts 401, prompts re-authentication, and retains form draft | User signs back in and resumes submission |

---

## 9. Open Decisions, Assumptions, and Risks

### 9.1 Assumptions
- **A-01:** <Assumption about existing roles, data availability, or infrastructure>.

### 9.2 Open Decisions
| ID | Question | Recommended Default | Owner | Target Date |
| --- | --- | --- | --- | --- |
| `OD-01` | <Unresolved policy or UX detail> | <Recommended option> | <Role> | YYYY-MM-DD |

### 9.3 Risks and Mitigations
| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| <Operational or adoption risk> | Low / Medium / High | Medium / High | <Concrete mitigation step> |

---

## 10. Traceability Matrix and Sign-Off

### 10.1 End-to-End Traceability
| Journey | Screen / Surface | Requirement IDs | Acceptance Criteria Verified |
| --- | --- | --- | --- |
| `CUJ-01` | `SCR-01` | `FR-<MOD>-01` | Happy path, validation error, unauthorized guard |

### 10.2 Stakeholder Sign-Off
| Role | Name | Status | Date |
| --- | --- | --- | --- |
| Product / Client Sponsor | <Name> | Pending | YYYY-MM-DD |
| Engineering Lead | <Name> | Pending | YYYY-MM-DD |
| Design / QA Lead | <Name> | Pending | YYYY-MM-DD |
```

---

## D. Mermaid Diagram Rules

1. **Allowed diagram types only:** `flowchart LR`, `flowchart TD`, `sequenceDiagram`, `erDiagram`, `stateDiagram-v2`. Never use `C4Context` or `C4Component`.
2. **Required YAML frontmatter:** Every diagram must begin with `---`, `title: "<Type>: <Scope>"`, `---`.
3. **Syntax safety:** Double-quote all `flowchart` node and edge labels containing parentheses, brackets, colons, or slashes (for example, `node["Review Form<br/>[Screen: SCR-02]"]`). Allow only `<br/>` as HTML.
4. **Complexity cap:** Keep each diagram to 12 or fewer nodes or messages; split larger flows into sub-journeys.
5. **Legend and plain-text equivalent:** Place a one-line `Legend:` whenever colors or line styles carry meaning, and always include a 2-to-4 sentence `Text equivalent:` (or `Equivalente textual:`) paragraph directly below the closing fence so PDF/DOCX readers get full clarity.

---

## E. Audit Report Format (Audit Mode Only)

When auditing an existing specification without editing it, output:
1. **Static Validator Result:** Exact output of `$HOME/.agents/scripts/check-spec.js`.
2. **Prioritized Findings:** `F<n> [Blocker|Important|Minor] <Section / ID>: <Issue> | Fix: <Concrete change>`.
3. **Readiness Verdict:** `READY FOR SIGN-OFF` (zero Blocker/Important findings) or `CHANGES REQUIRED`.

---

## F. Self-Audit Checklist (When `check-spec.js` Cannot Be Executed)

- [ ] Frontmatter contains `title`, `status`, `version`, `date`, `author`, and `owner`.
- [ ] All 10 sections are present with zero leftover `<placeholder>`, `TODO`, `TBD`, or en/em-dashes.
- [ ] Every `CUJ-*` connects to at least one screen (`SCR-*`) and one functional requirement (`FR-*` / `RF-*`).
- [ ] Every screen (`SCR-*`) includes a complete **5-State UI Matrix** (`Default / Populated`, `Empty`, `Loading`, `Error`, `Disabled / Unauthorized`).
- [ ] Every `FR-*` / `RF-*` includes concrete `Given / When / Then` (or `Dado / Cuando / Entonces`) acceptance criteria.
- [ ] Every Mermaid block has a quoted `title`, valid syntax, <=12 nodes/messages, and a `Text equivalent:` below it.
- [ ] Traceability matrix (Section 10.1) maps 100% of journeys, screens, and requirements.
