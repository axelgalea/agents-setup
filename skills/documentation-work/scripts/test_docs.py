"""Tests for docs.py. Run: python3 -m unittest discover -s scripts"""

import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE / "docs.py"

CODE = """// limits for one order
export const MAX_GUESTS = 6;
export function confirmOrder(key) { return key; }
"""

BRIEF = """---
type: brief
version: "1"
status: draft
baseline: "greenfield"
modules: ["orders"]
owner: unknown
approved_by: none
delivered: none
release: none
updated: "2026-12-28"
---

# Safe retries

## Outcome and scope

Guests confirm twice when the network fails.

## Proposed behavior

### RN-ORD-04 · Repeating a confirmation never creates a second order

**Proposed (new).** One key binds one order.

| Case | Starting state | Action | Expected result | Required check |
| --- | --- | --- | --- | --- |
| A | K7 is unused | Confirm | Returns O17 | integration |
| B | O17 is stored | Repeat K7 | Returns O17 | integration |

## Open questions

| Question | Rules | Default | Approval | Who decides |
| --- | --- | --- | --- | --- |
| Window? | RN-ORD-04 | 24 h | non-blocking | product |
"""

RECORD = """---
type: record
module: "orders"
status: current
commit: "@A"
reviewed: "2026-12-28"
coverage: partial
review_scope: "confirmations"
owner: unknown
rule_reviews: {}
retired_ids: []
---

# Orders

## Rules

### RN-ORD-04 · Repeating a confirmation never creates a second order

- **Enforced in:** `src/orders.ts#confirmOrder`

| Case | Evidence | Source | Result or gap |
| --- | --- | --- | --- |
| Retry | tested | @A, `tests/orders.test.ts` | one order |
| Race | implemented | `src/orders.ts#confirmOrder` | no test |

### RN-ORD-05 · An order has at most six guests

- **Enforced in:** `src/limits.ts#MAX_GUESTS`

| Case | Evidence | Source | Result or gap |
| --- | --- | --- | --- |
| Seven | implemented | `src/limits.ts#MAX_GUESTS` | no test |

## Limits

- Payments were not reviewed. See [the rules](#rules).
"""


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve() / "repo"
        self.root.mkdir()
        self.git("init", "-q", "-b", "main")
        self.write("src/orders.ts", CODE)
        self.write("src/limits.ts", "export const MAX_GUESTS = 6;\n")
        self.write("src/auth.ts", "export const roles = ['agent'];\n")
        self.write("tests/orders.test.ts", "test('RN-ORD-04 retry', () => {});\n")
        self.a = self.save("start")

    def tearDown(self):
        self.tmp.cleanup()

    def git(self, *args):
        run = subprocess.run(["git", "-C", str(self.root), "-c", "user.name=t", "-c", "user.email=t@example.com", *args],
                             capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stderr)
        return run.stdout.strip()

    def write(self, rel, text):
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, "utf-8")
        return rel

    def save(self, message):
        self.git("add", "-A")
        self.git("commit", "-q", "--allow-empty", "-m", message)
        return self.git("rev-parse", "--short=8", "HEAD")

    def run_raw(self, *args, cwd=None):
        run = subprocess.run([sys.executable, str(SCRIPT), *args], cwd=cwd or self.root, capture_output=True, text=True)
        self.assertNotIn("Traceback", run.stderr)
        return run

    def run_docs(self, *args, cwd=None):
        run = self.run_raw(*args, "--text", cwd=cwd)
        return run.returncode, run.stdout + run.stderr

    def check(self, text, rel="docs/x.md"):
        self.write(rel, text)
        return self.run_docs("check", rel)

    def clean(self, text, rel="docs/x.md"):
        code, out = self.check(text, rel)
        self.assertEqual(code, 0, out)
        self.assertIn("0 errors, 0 warnings", out)

    def finds(self, kind, text, rel="docs/x.md"):
        _, out = self.check(text, rel)
        self.assertRegex(out, rf"(?m)^(error|warning)  {kind}  ", out)
        return out

    def record(self, **swap):
        text = RECORD.replace("@A", self.a)
        for old, new in swap.items():
            text = text.replace(old, new)
        return text


class ValidDocuments(Base):
    def test_brief_and_record(self):
        self.clean(BRIEF, "docs/changes/a.md")
        self.clean(self.record(), "docs/modules/orders.md")

    def test_descriptive_brief_case_labels(self):
        text = BRIEF.replace("| A |", "| A · First confirmation |").replace("| B |", "| B · Lost response retry |")
        self.clean(text, "docs/changes/a.md")

    def test_front_matter_with_trailing_spaces(self):
        self.clean(self.record().replace("---\n", "---   \n", 1))

    def test_spanish_headings_and_prose(self):
        text = self.record().replace("## Rules", "## Reglas").replace("(#rules)", "(#reglas)").replace("Enforced in", "Aplicada en") \
            .replace("| Case | Evidence | Source | Result or gap |", "| Caso | Evidencia | Fuente | Resultado o vacío |")
        self.clean(text)
        self.clean(BRIEF.replace("Proposed behavior", "Comportamiento propuesto").replace("Case |", "Caso |")
                   .replace("**Proposed (new).**", "**Propuesto (nuevo).**"), "docs/y.md")

    def test_windows_line_ends_and_bom(self):
        (self.root / "docs").mkdir()
        (self.root / "docs/x.md").write_bytes(("\ufeff" + self.record().replace("\n", "\r\n")).encode())
        code, out = self.run_docs("check", "docs/x.md")
        self.assertIn("0 errors, 0 warnings", out)

    def test_replacement_of_a_retired_rule_is_not_retired(self):
        text = self.record().replace("retired_ids: []", "retired_ids: [RN-ORD-02]") + \
            "\n## Retired IDs\n\n| ID | Reason | Replaced by |\n| --- | --- | --- |\n| RN-ORD-02 | Split | RN-ORD-04 |\n"
        self.clean(text, "docs/modules/orders.md")
        self.clean(BRIEF, "docs/changes/a.md")

    def test_closed_brief_may_name_an_id_that_was_retired(self):
        self.write("docs/modules/orders.md", "---\ntype: record\nretired_ids: [RN-ORD-07]\n---\nRN-ORD-07 was dropped.\n")
        text = BRIEF.replace("RN-ORD-04", "RN-ORD-07").replace("status: draft", "status: approved").replace("approved_by: none", "approved_by: Ana, PR 12")
        self.finds("retired-id", text)
        # A fenced closure table must not bypass the retired-id guard.
        self.finds("retired-id", text + "\n```markdown\n| RN-ORD-07 / A | withdrawn |\n```\n")
        self.clean(text + "\n## Closure\n\n| Rule / case | Disposition |\n| --- | --- |\n| RN-ORD-07 / A | withdrawn |\n")
        self.clean(text + "\n## Closure\n\n| Rule / case | Disposition |\n| --- | --- |\n| RN_ORD_07 / A | withdrawn |\n")

    def test_quoted_code_and_non_file_hashes_are_not_findings(self):
        extra = "\nHosts `localhost:3000`, `api.example.com:443` and `127.0.0.1:80`. Mail `a@b.com`. Actions `${{ secrets.X }}`.\n" \
                "Issue `org/repo#123`, selector `div.card#main`, domain `example.com#top`.\n" \
                "\n````markdown\n[broken](nope.md) {{x}}\n```\n### RN-ORD-04 · twice\n```\n````\n\n<!-- {{note}} -->\n"
        self.clean(self.record() + extra)

    def test_inline_triple_backticks_do_not_swallow_document(self):
        text = self.record() + "\n```inline``` text\n\n[broken](missing.md)\n"
        self.finds("link", text)

    def test_blocking_outside_open_questions_does_not_block_approval(self):
        approved = BRIEF.replace("status: draft", "status: approved").replace("approved_by: none", "approved_by: Ana, PR 12")
        contract = "\n## Contract\n\n| Job | Mode |\n| --- | --- |\n| sync | blocking |\n"
        jobs = "\n## Jobs and events\n\n| Job | Mode |\n| --- | --- |\n| sync | blocking |\n"
        header_only = "\n## Notes\n\n| Item | blocking |\n| --- | --- |\n| sync | no |\n"
        self.clean(approved + contract)
        self.clean(approved + jobs)
        self.clean(approved + header_only)
        # An Approval column with `blocking` still fails even under a non-question heading.
        self.finds("approval", approved + "\n## Contract\n\n| Item | Approval |\n| --- | --- |\n| sync | blocking |\n")

    def test_paths_with_brackets_and_groups(self):
        self.write("app/(shop)/[id]/page.tsx", "export function GET() {}\n")
        self.a = self.save("route")
        self.clean(self.record() + "\nSee `app/(shop)/[id]/page.tsx#GET` and [page](<../app/(shop)/[id]/page.tsx>).\n")
        self.finds("citation", self.record() + "\nSee `app/(shop)/[id]/page.tsx#POST`.\n")

    def test_links_and_expressions_of_site_generators(self):
        self.write("docs/guide.md", "# Guide\n\n## First step\n\n## server.host <Badge />\n")
        self.clean(self.record() + "\n[a](/guide/api) [b](/logo.svg) [c](./guide) [d](guide.html#first-step) [e](/docs/guide.md) [f](/guide.md?x=1#server-host) "
                   "[g](guide.md#serverhost) [h](?tab=2)\n"
                   "\n{{ member.name }} <img style={{width: '100%'}} />\n")
        self.finds("link", self.record() + "\n[a](/docs/none.md)\n")
        self.finds("link", self.record() + "\n[a](./guide#second-step)\n")

    def test_random_input_never_crashes(self):
        import random
        chance = random.Random(7)
        pieces = ["---", "\n", "\n", "|", "`", "```", "~~~", "{{", "}}", "### RN-ORD-04", "RN_ORD_", "#", "a.b#c", "[x](", ")", "[", "<!--", "-->",
                  "type: record\n", "type: brief\n", "rule_reviews:", "  x: y\n", "- z\n", "tested", self.a, "é", "\\", "\t", " / A ", "status: current\n"]
        for _ in range(60):
            text = chance.choice(["", "---\ntype: record\n", "---\ntype: brief\n"]) + "".join(chance.choices(pieces, k=chance.randint(0, 80)))
            self.assertIn(self.check(text)[0], (0, 1))
            self.assertIn(self.run_docs("affected", "docs/x.md")[0], (0, 1, 2))

    def test_other_documents(self):
        self.clean("# Decision\n\nSee `src/orders.ts#confirmOrder`.\n", "docs/decisions/0001-x.md")
        self.finds("link", "# Runbook\n\n[a](missing.md)\n")

    def test_the_templates_pass_once_filled(self):
        for name in ("brief", "record"):
            text = (HERE.parent / "references" / f"{name}.md").read_text("utf-8")
            template = re.search(r"````markdown\n(.*?)````", text, re.S).group(1)
            fill = {"{{MOD}}": "ORD", "{{nn}}": "01", "{{module}}": "orders", "{{YYYY-MM-DD}}": "2026-12-28",
                    "{{YYYY-MM-DD or unknown}}": "2026-12-28", "{{commit inspected, greenfield or unknown}}": self.a,
                    "{{commit at which the whole scope was reviewed, or unknown}}": self.a,
                    "{{tested, implemented, unverified or contradicted}}": "implemented",
                    "{{commit, test path and name, or `path#Symbol`}}": "`src/orders.ts#confirmOrder`"}
            for old, new in fill.items():
                template = template.replace(old, new)
            template = template.replace("`path#Symbol`", "`src/orders.ts#confirmOrder`")
            self.assertIn("0 errors", self.check(re.sub(r"\{\{.*?\}\}", "text", template))[1])
            self.finds("placeholder", template)
        sys_text = (HERE.parent / "references" / "system.md").read_text("utf-8")
        templates = re.findall(r"````markdown\n(.*?)````", sys_text, re.S)
        self.assertGreaterEqual(len(templates), 2)
        for idx, tmpl in enumerate(templates):
            self.clean(re.sub(r"\{\{.*?\}\}", "text", tmpl), f"docs/sys-{idx}.md")


class BrokenDocuments(Base):
    def test_mutations_of_a_record(self):
        good = self.record()
        cases = {
            "front-matter": good.replace('owner: unknown\n', ""),
            "status": good.replace("status: current", "status: done"),
            "date": good.replace("2026-12-28", "28/12/2026"),
            "commit": good.replace(f'commit: "{self.a}"', 'commit: "deadbeef"'),
            "line-number": good.replace("orders.ts#confirmOrder", "orders.ts:3"),
            "citation": good.replace("#confirmOrder", "#cancelOrder"),
            "link": good.replace("(#rules)", "(#nowhere)"),
            "evidence": good.replace("| implemented |", "| probably |").replace("| tested |", "| yes |"),
            "duplicate-id": good.replace("RN-ORD-05", "RN-ORD-04"),
            "placeholder": good + "\n{{more}}\n",
            "diagram": good + "\n```mermaid\nflowchart LR\nA-->B\n```\n\n## Next\n",
            "unfinished": good + "\nTBD\n",
            "retired": good.replace("retired_ids: []", "retired_ids: [RN-ORD-01]"),
        }
        for kind, text in cases.items():
            with self.subTest(kind):
                self.assertNotEqual(text, good)
                self.finds(kind, text)

    def test_empty_symbol_and_modern_extensions(self):
        self.finds("citation", self.record() + "\nSee `src/orders.ts#()`.\n")
        self.finds("citation", self.record() + "\nSee `src/orders.ts#::`.\n")
        for missing in ("app.mts#init", "schema.prisma#Order", "Page.svelte#load", "Doc.mdx#Intro"):
            with self.subTest(missing):
                self.finds("citation", self.record() + f"\nSee `{missing}`.\n")

    def test_mutations_of_a_brief(self):
        approved = BRIEF.replace("status: draft", "status: approved")
        self.finds("approval", approved)
        named = approved.replace("approved_by: none", "approved_by: Ana, PR 12, 2026-12-28")
        self.clean(named)
        self.finds("approval", named.replace("non-blocking", "blocking"))
        self.finds("cases", BRIEF.replace("| B | O17 is stored | Repeat K7 | Returns O17 | integration |\n", ""))

    def test_messages(self):
        """Each control has its own message, so that no other finding can hide a broken one."""
        good, brief = self.record(), BRIEF
        reviews = lambda text: good.replace("rule_reviews: {}", "rule_reviews:" + text)
        for text, message in (
            (good.replace("type: record\n", ""), "defines rules but its front matter has no"),
            (good.replace("owner: unknown", "owner: '{{name}}'"), "front matter `owner` still has a placeholder"),
            (good + "\nRun `{{command}}`.\n", "looks like a placeholder"),
            (good + "\n`src/none.ts#x`\n", "src/none.ts does not exist"),
            (good + "\n`docs/x.md#Nothing here`\n", "no heading `Nothing here`"),
            (good.replace("coverage: partial", "coverage: some"), "`coverage` must be"),
            (reviews(" yes"), "must map each rule"),
            (reviews(f"\n  RN-ORD-77: '{self.a}'"), "names RN-ORD-77"),
            (reviews("\n  RN-ORD-04: deadbeef"), "`rule_reviews` RN-ORD-04: deadbeef is not"),
            (good.replace("- **Enforced in:** `src/limits.ts#MAX_GUESTS`\n", "").replace("`src/limits.ts#MAX_GUESTS`", "limits"),
             "RN-ORD-05 cites no"),
            (good.replace(f'commit: "{self.a}"', "commit: unknown"), "a current record needs a commit"),
            (brief.split("### RN")[0], "the brief defines no rule"),
            (brief.replace("| B |", "| A |").replace("| Window?", "| B | x | y | z |\n| Window?"), "repeats a case label"),
            (brief + "\n| RN-ORD-04 / A | fine |\n", "needs one of verified"),
        ):
            with self.subTest(message):
                self.assertIn(message, self.check(text)[1])
        self.assertEqual(self.check(good + "\n`docs/x.md#Limits` and `docs/x.md#limits`\n")[0], 0)

    def test_two_open_briefs_with_the_same_id(self):
        self.write("docs/changes/a.md", BRIEF)
        self.clean(BRIEF, "docs/changes/b.md")
        self.finds("duplicate-id", BRIEF.replace("Repeating a confirmation never creates a second order", "Tips are optional"), "docs/changes/b.md")

    def test_tested_needs_a_real_commit(self):
        self.finds("evidence", self.record().replace(f"tested | {self.a}", "tested | yesterday"))
        self.finds("evidence", self.record().replace(f"tested | {self.a}", "tested | deadbeef"))

    def test_symbol_only_in_a_comment(self):
        self.write("src/orders.ts", "// confirmOrder was removed\nexport const x = 1;\n")
        self.a = self.save("gone")
        self.finds("citation", self.record())

    def test_secrets(self):
        for secret in ("ghp_" + "a1B2" * 9, "AKIA" + "ABCD1234" * 2, "postgres://admin:hunter22@db/x", "sk_" + "live_" + "a1" * 12):
            with self.subTest(secret[:6]):
                self.finds("secret", self.record() + f"\n```\n{secret}\n```\n")
        self.clean(self.record() + "\n`postgres://user:<password>@db/x`\n")

    def test_current_needs_one_clean_review(self):
        self.finds("status", self.record().replace("rule_reviews: {}", f'rule_reviews:\n  RN-ORD-04: "{self.a}"'))
        self.finds("status", self.record().replace("| implemented |", "| contradicted |"))
        self.write("src/limits.ts", "export const MAX_GUESTS = 9;\n")
        self.finds("status", self.record())
        self.save("nine")
        self.finds("drift", self.record())

    def test_test_result_older_or_newer_than_the_code(self):
        old = self.a
        self.write("src/orders.ts", CODE + "// changed\n")
        newer = self.save("change")
        self.a = newer
        self.finds("stale-test", self.record().replace(f"tested | {newer}", f"tested | {old}"))
        # Mentioning both the regression commit and the passing commit is not stale.
        self.clean(self.record().replace(f"tested | {newer}", f"tested | fixed {old} at {newer}"))
        # A test commit newer than a draft review commit is not stale.
        draft = RECORD.replace("@A", old).replace("status: current", "status: draft").replace(f"tested | {old}", f"tested | {newer}")
        self.clean(draft)

    def test_same_rule_in_two_records(self):
        self.write("docs/modules/a.md", self.record())
        self.finds("duplicate-id", self.record(), "docs/modules/b.md")

    def test_outside_the_repository(self):
        self.finds("citation", self.record() + "\n`../../etc/passwd#root`\n")

    def test_a_record_may_cite_itself(self):
        self.clean(self.record() + "\nSee `docs/x.md#Rules`.\n")


class Closure(Base):
    def closed(self, rows, status="implemented", release="none", delivered=None):
        return BRIEF.replace("status: draft", f"status: {status}").replace("approved_by: none", "approved_by: Ana, PR 12") \
            .replace("delivered: none", f'delivered: "{delivered or self.a}"').replace("release: none", f"release: {release}") \
            + "\n## Closure of version 1\n\n| Rule / case | Disposition | Evidence |\n| --- | --- | --- |\n" + rows

    def test_gates(self):
        a, b = f"| RN-ORD-04 / A | verified | {self.a} |\n", f"| RN-ORD-04 / B | verified | {self.a} |\n"
        self.clean(self.closed(a + b))
        self.clean(self.closed(a + "| RN-ORD-04 / B | withdrawn | decision 4 |\n"))
        self.clean(self.closed(a + "| RN-ORD-04 / B | open | none |\n", status="approved"))
        self.clean(self.closed(a + "| RN-ORD-04 / B | open | none |\n" + b))
        self.clean(self.closed(a + b, "shipped", "v1.4 in production, deploy 88"))
        for name, text in {
            "missing case": self.closed(a),
            "open case": self.closed(a + "| RN-ORD-04 / B | open | none |\n"),
            "deferred case": self.closed(a + "| RN-ORD-04 / B | deferred | decision 4 |\n"),
            "unknown case": self.closed(a + b + f"| RN-ORD-04 / C | verified | {self.a} |\n"),
            "nothing verified": self.closed("| RN-ORD-04 / A | withdrawn | x |\n| RN-ORD-04 / B | withdrawn | x |\n"),
            "free text": self.closed(a + "| RN-ORD-04 / B | looks fine | x |\n"),
        }.items():
            with self.subTest(name):
                self.finds("closure", text)
        self.finds("delivery", self.closed(a + b, "shipped"))
        self.finds("delivery", self.closed(a + b, delivered="deadbeef"))

    def test_superseded_and_retired_gates(self):
        self.write("docs/changes/new.md", BRIEF)
        sup = BRIEF.replace("status: draft", "status: superseded")
        self.finds("closure", sup)
        self.clean(sup + "\nSuperseded by [new](new.md).\n", "docs/changes/old.md")
        self.finds("closure", sup + "\nSuperseded by [new](new.md).\n\n| RN-ORD-04 / A | open | none |\n", "docs/changes/old.md")
        ret = BRIEF.replace("status: draft", "status: retired")
        self.clean(ret)
        self.finds("closure", ret + "\n| RN-ORD-04 / A | deferred | later |\n")

    def test_verified_at_another_commit(self):
        old = self.a
        new = self.save("later")
        rows = f"| RN-ORD-04 / A | verified | {new} |\n| RN-ORD-04 / B | verified | {old} |\n"
        self.assertIn("RN-ORD-04 / B is verified, but not at the delivered commit", self.finds("closure", self.closed(rows, delivered=new)))


class Ids(Base):
    def next(self, mod="ORD"):
        return re.search(r"next: (\S+)", self.run_docs("ids", mod)[1]).group(1)

    def test_every_source(self):
        self.assertEqual(self.next(), "RN-ORD-05")
        self.write("tests/a_test.py", "def test_RN_ORD_6_padding(): pass\n")
        self.assertEqual(self.next(), "RN-ORD-07")
        self.write("docs/old.md", "### RN-ORD-09: old\n")
        self.save("add")
        (self.root / "docs/old.md").unlink()
        self.save("delete")
        self.assertEqual(self.next(), "RN-ORD-10")
        self.save("Implement RN-ORD-12")
        self.assertEqual(self.next(), "RN-ORD-13")
        self.git("checkout", "-q", "-b", "other")
        self.write("docs/b.md", "RN-ORD-14\n")
        self.save("branch")
        self.git("checkout", "-q", "main")
        self.assertEqual(self.next(), "RN-ORD-15")
        self.assertEqual(self.next("PAY"), "RN-PAY-01")

    def test_id_that_lived_only_between_two_merges(self):
        for name in ("one", "two"):
            self.git("checkout", "-q", "-b", name, self.a)
            self.write("docs/m.md", f"{name} side\n")
            self.save("side")
        self.git("checkout", "-q", "main")
        for name, text in (("one", "RN-ORD-30\n"), ("two", "gone\n")):
            self.write(f"src/{name}.ts", "x\n")
            self.save("main")
            subprocess.run(["git", "-C", str(self.root), "-c", "user.name=t", "-c", "user.email=t@example.com",
                            "merge", "-q", "--no-commit", name], capture_output=True)
            self.write("docs/m.md", text)
            self.save("merge")
        self.assertEqual(self.next(), "RN-ORD-31")

    def test_examples_of_installed_skills_do_not_count(self):
        self.write(".claude/skills/any/SKILL.md", "x")
        self.write(".claude/skills/any/references/b.md", "RN-ORD-40\n")
        self.save("skill")
        self.assertEqual(self.next(), "RN-ORD-05")
        self.write("src/skills/skills.test.ts", "test('RN-ORD-08 a real rule')\n")
        self.assertEqual(self.next(), "RN-ORD-09")

    def test_incomplete_history_is_provisional(self):
        self.save("second")
        clone = self.root.parent / "clone"
        subprocess.run(["git", "clone", "-q", "--depth", "1", f"file://{self.root}", str(clone)], check=True, capture_output=True)
        code, out = self.run_docs("ids", "ORD", cwd=clone)
        self.assertEqual(code, 1)
        self.assertIn("PROVISIONAL", out)

    def test_retired_and_other_prefix(self):
        self.write("docs/modules/o.md", "---\ntype: record\nretired_ids:\n  - RN-ORD-08\n---\nRN-ORD-08\nREQ-ORD-20\n")
        out = self.run_docs("ids", "ORD")[1]
        self.assertIn("RN-ORD-08  retired in docs/modules/o.md", out)
        self.assertIn("next: REQ-ORD-21", self.run_docs("ids", "ORD", "--prefix", "REQ")[1])


class Affected(Base):
    REL = "docs/modules/orders.md"

    def affected(self, text, *args):
        self.write(self.REL, text)
        return self.run_docs("affected", self.REL, *args)

    def test_nothing_changed(self):
        code, out = self.affected(self.record())
        self.assertEqual(code, 0, out)
        self.write("docs/changes/a.md", BRIEF)
        self.write("docs/notes.md", "# Access policy\n")
        code, out = self.affected(self.record())
        self.assertNotIn("a.md", out)
        self.assertIn("docs/notes.md (uncommitted)", out)

    def test_reverted_value_after_a_partial_review(self):
        self.write("src/limits.ts", "export const MAX_GUESTS = 8;\n")
        b = self.save("eight")
        self.write("src/limits.ts", "export const MAX_GUESTS = 6;\n")
        self.save("six again")
        code, out = self.affected(self.record().replace("rule_reviews: {}", f"rule_reviews:\n  RN-ORD-05: '{b}'"))
        self.assertEqual(code, 1)
        self.assertRegex(out, r"RECHECK RN-ORD-05: src/limits.ts \(changed\)")
        self.assertRegex(out, r"same    RN-ORD-04")

    def test_move_and_uncited_dependency(self):
        self.git("mv", "src/limits.ts", "src/rules.ts")
        self.write("src/auth.ts", "export const roles = [];\n")
        self.save("move")
        self.write("src/auth.ts", "export const roles = ['admin'];\n")
        _, out = self.affected(self.record())
        self.assertIn("src/limits.ts (moved to src/rules.ts)", out)
        self.assertIn("  src/auth.ts (changed, uncommitted)", out)

    def test_uncommitted_missing_and_contradicted(self):
        self.write("src/limits.ts", "export const MAX_GUESTS = 7;\n")
        self.assertIn("src/limits.ts (uncommitted)", self.affected(self.record())[1])
        self.assertIn("Recheck: RN-ORD-04, RN-ORD-05", self.affected(self.record().replace(self.a, "deadbeef"))[1])
        self.assertIn("Recheck", self.affected(self.record().replace(f'commit: "{self.a}"', "commit: unknown"))[1])
        self.assertIn("unresolved contradiction", self.affected(self.record().replace("| implemented |", "| contradicted |"))[1])


class JsonOutput(Base):
    def test_json_is_the_default(self):
        self.write("docs/modules/orders.md", self.record())
        for args, expected in (
            (("check", "docs/modules/orders.md"), "check"),
            (("ids", "ORD"), "ids"),
            (("affected", "docs/modules/orders.md"), "affected"),
        ):
            with self.subTest(expected):
                run = self.run_raw(*args)
                self.assertEqual(run.returncode, 0, run.stderr)
                self.assertEqual(json.loads(run.stdout)["command"], expected)

    def test_errors_stay_out_of_stdout(self):
        run = self.run_raw("check", "missing.md")
        self.assertEqual((run.returncode, run.stdout), (2, ""))
        self.assertIn("file not found", run.stderr)


class Limits(Base):
    def test_bad_input(self):
        self.assertEqual(self.run_docs("check", "missing.md")[0], 2)
        self.assertEqual(self.run_docs("check")[0], 2)
        self.assertEqual(self.run_docs("ids", "--prefix", ".*")[0], 2)
        self.assertEqual(self.run_docs("ids", "ABCDEF")[0], 0)
        self.assertEqual(self.run_docs("ids", "ABCDEFG")[0], 2)
        self.assertEqual(self.run_docs("affected", self.write("docs/x.md", BRIEF))[0], 2)
        self.assertEqual(self.run_docs("affected", self.write("docs/x.md", self.record()), "--target", "--output=x")[0], 2)

    def test_without_git(self):
        folder = self.root.parent / "plain"
        (folder / "docs").mkdir(parents=True)
        (folder / "docs/x.md").write_text(BRIEF, "utf-8")
        (folder / "docs/y.md").write_text(BRIEF.replace("greenfield", "4f2c9e1"), "utf-8")
        self.assertEqual(self.run_docs("check", "docs/x.md", cwd=folder)[0], 0)
        self.assertIn("no git repository here", self.run_docs("check", "docs/y.md", cwd=folder)[1])
        self.assertIn("PROVISIONAL", self.run_docs("ids", "ORD", cwd=folder)[1])

    def scope(self, *paths):
        code, out = self.run_docs("scope", *paths)
        self.assertEqual(code, 0, out)
        return json.loads(out)

    def test_scope_small_module_has_no_lanes(self):
        self.write("tests/orders.test.ts", "expect(confirmOrder('K7')).toBe('K7')\n")
        self.write("src/.env", "TOKEN=real\n")
        self.write("docs/x.md", self.record())
        found = self.scope("src/orders.ts")
        self.assertEqual([(f["path"], f["test"]) for f in found["files"]],
                         [("src/orders.ts", False), ("tests/orders.test.ts", True)])
        self.assertEqual(found["lanes"], [])
        self.assertIn({"path": "docs/x.md", "type": "record", "status": "current"}, found["docs"])
        self.assertNotIn("src/.env", json.dumps(self.scope("src")))
        self.assertEqual(self.run_docs("scope")[0], 2)
        self.assertEqual(self.run_docs("scope", "..")[0], 2)
        self.assertEqual(self.run_docs("scope", "missing")[0], 2)

    def test_scope_splits_a_large_module_once(self):
        for name in "abcdefgh":
            self.write(f"big/{name}.ts", "x\n" * 1500)
            self.write(f"big/{name}.test.ts", "x\n" * 500)
        found = self.scope("big")
        self.assertEqual(len(found["lanes"]), 4)
        placed = [f for lane in found["lanes"] for f in lane["files"]]
        self.assertEqual(sorted(placed), [f["path"] for f in found["files"]])
        for lane in found["lanes"]:
            self.assertLess(lane["lines"], 6000)
            for f in lane["files"]:
                self.assertIn(f.replace(".test.ts", ".ts"), lane["files"])

    def test_scope_lanes_can_be_chosen(self):
        for name in "abcdef":
            self.write(f"big/{name}.ts", "x\n" * 1000)
        self.assertEqual(len(self.scope("big", "--lanes", "6")["lanes"]), 6)
        self.assertEqual(self.scope("big", "--lanes", "0")["lanes"], [])
        self.assertEqual(len(self.scope("src/orders.ts", "--lanes", "3")["lanes"]), 1)
        self.assertEqual(self.run_docs("scope", "big", "--lanes", "-1")[0], 2)

    def test_scope_with_one_huge_file(self):
        self.write("big/a.ts", "x\n" * 9000)
        self.write("big/b.ts", "x\n")
        lanes = self.scope("big")["lanes"]
        self.assertEqual(sorted(f for lane in lanes for f in lane["files"]), ["big/a.ts", "big/b.ts"])

    def test_notes(self):
        self.write("tests/orders.test.ts", "expect(confirmOrder('K7')).toBe('K7')\n")
        run = self.root.parent / "run"
        run.mkdir()
        (run / "scope.json").write_text(json.dumps({"lanes": [
            {"id": "L1", "files": ["src/orders.ts"]}, {"id": "L2", "files": ["tests/orders.test.ts"]}]}), "utf-8")
        note = {"claim": "At most six guests", "kind": "contract", "source": "src/orders.ts#MAX_GUESTS",
                "quote": "export const  MAX_GUESTS = 6;", "test": "tests/orders.test.ts",
                "asserts": "expect(confirmOrder('K7')).toBe('K7')", "gap": "none"}

        def run_with(read=("src/orders.ts",), **change):
            (run / "L1.json").write_text(json.dumps({"read": list(read), "notes": [{**note, **change}]}), "utf-8")
            code, out = self.run_docs("notes", str(run))
            return code, json.loads(out)

        code, out = run_with()
        self.assertEqual((code, list(out["errors"]), out["unread"]), (1, ["L2"], {"L2": ["tests/orders.test.ts"]}))
        (run / "L2.json").write_text(json.dumps({"read": ["tests/orders.test.ts"], "notes": []}), "utf-8")
        code, out = run_with()
        self.assertEqual((code, out["ok"], out["read_yourself"]), (0, True, ["src/orders.ts#MAX_GUESTS"]))
        self.assertEqual(run_with(kind="flow")[1]["read_yourself"], [])
        self.assertEqual(run_with(read=())[1]["unread"], {"L1": ["src/orders.ts"]})
        for change, message in (
            ({"quote": "export const MAX_GUESTS = 8;"}, "quote is not in src/orders.ts"),
            ({"quote": "= 6;"}, "too short"),
            ({"source": "src/orders.ts#gone"}, "does not appear"),
            ({"source": "src/orders.ts"}, "path#Symbol"),
            ({"source": "../x.ts#a"}, "not a readable file"),
            ({"asserts": "expect(orders).toBe(1)"}, "asserts is not in"),
            ({"kind": "big"}, "kind must be"),
            ({"gap": ""}, "needs text in gap"),
            ({"claim": "Uses AKIA" + "ABCDEFGHIJKLMNOP"}, "withheld"),
        ):
            with self.subTest(message=message):
                code, out = run_with(**change)
                self.assertEqual((code, out["notes"]), (1, []))
                self.assertIn(message, " ".join(out["errors"]["L1"]))
                self.assertNotIn("AKIA", json.dumps(out))
        (run / "L1.json").write_text("{", "utf-8")
        self.assertEqual(self.run_docs("notes", str(run))[0], 1)
        self.assertEqual(self.run_docs("notes", str(self.root))[0], 2)

    def test_never_writes(self):
        self.write("docs/x.md", self.record())
        before = {p: p.stat().st_mtime_ns for p in self.root.rglob("*") if p.is_file()}
        for args in (("check", "docs/x.md"), ("ids", "ORD"), ("affected", "docs/x.md"), ("scope", "src")):
            self.run_docs(*args)
        self.assertEqual(before, {p: p.stat().st_mtime_ns for p in self.root.rglob("*") if p.is_file()})

    def test_from_a_subfolder(self):
        self.write("docs/x.md", self.record())
        code, out = self.run_docs("check", "x.md", cwd=self.root / "docs")
        self.assertEqual(code, 0, out)


if __name__ == "__main__":
    unittest.main()
