# Templates

Use only the one you need. Delete empty sections. If the document has no front matter, end it with `Owner: {{team or unknown}} · Reviewed: {{YYYY-MM-DD}}`.

| Document | Sections, in order | Rules |
| --- | --- | --- |
| README | What it is and for whom. Requirements. Install. Run. Test. Configuration. Where to read next. | If a new developer cannot run it with these steps alone -> it is incomplete. |
| Tutorial | What you will build. Requirements. Steps, each with its visible result. Next steps. | If a step offers a choice -> choose for the reader. If it needs theory -> link it. |
| How-to guide | Goal. Requirements. Steps. How to verify. Common failures. | If it teaches basics -> cut it. |
| API reference | Per operation: purpose, caller and permission, input, output, errors, limits, behavior when repeated, one example. Versioning and deprecations. | If a schema exists -> generate from it or link it. If an error can happen -> document how to handle it. |
| System overview | Purpose and users. Quality goals. Context diagram. Modules table: responsibility, entry point, owner, link. One operation from start to finish. Deployment. Dependencies and what fails without them. Known risks. | If it repeats a module's document -> link it. |
| Decision | Status, date, who approved. Context. Options with trade-offs. Decision. Consequences, good and bad. When to revisit. | If accepted -> never rewrite it. Write a new one and link both ways. If the reason is not recorded -> `unknown`. |
| Runbook | Symptom and impact. Confirm it. Diagnose, read-only. Recover: authority, steps, side effects, when to stop. Verify. Roll back. Escalate to. | If a step was never rehearsed -> `untested`. Never run recovery steps to document them. |
| Postmortem | Summary. Impact in numbers. Timeline with time zone. Causes. What worked and what did not. Actions with owner and date. | If it blames a person -> describe the system condition instead. |

Decision `status`: `proposed`, `accepted` or `superseded`.
