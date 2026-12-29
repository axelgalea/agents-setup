#!/usr/bin/env python3
"""Read-only helper for the documentation-work skill. Standard library only.

  docs.py check DOC          validate a brief, a record or any other Markdown document
  docs.py ids [MOD]          list used rule IDs, including deleted ones, and the next free ID
  docs.py affected RECORD    list the rules to recheck after the code changed
  docs.py scope PATH...      list a module's files, tests, related docs and the split for parallel readers
  docs.py notes DIR          check the notes that parallel readers wrote, and merge them

Options: --repo PATH (default .), --prefix RN, --target REV (affected only, default HEAD),
--lanes N (scope only, 0 turns the split off), --text (readable output). Results are JSON on stdout by default. Errors go to stderr.
Exit codes: 0 nothing to do, 1 findings, 2 could not run.

A clean result proves that the document is well formed. It does not prove that it is true.
"""

import argparse
import datetime
import json
import os
import re
import subprocess
import sys
import urllib.parse
from pathlib import Path

BRIEF_KEYS = ("version", "status", "baseline", "modules", "owner", "approved_by", "delivered", "release", "updated")
RECORD_KEYS = ("module", "status", "commit", "reviewed", "coverage", "review_scope", "owner")
BRIEF_STATUS = ("draft", "approved", "implemented", "shipped", "superseded", "retired")
RECORD_STATUS = ("draft", "current", "retired")
LABELS = ("tested", "implemented", "unverified", "contradicted")
DISPOSITIONS = ("verified", "open", "deferred", "withdrawn", "replaced")
CLOSED = ("verified", "withdrawn", "replaced")
EMPTY = (None, "", "none", "unknown", [], {})
MOD_RE = r"[A-Z][A-Z0-9]{1,5}"
CASE_LABEL = re.compile(r"^([A-Z]\d*)(?:\s*[·:—–-]\s+\S.*)?$")
NON_QUESTION_SECTION = re.compile(
    r"\b(?:contract|contrato|options|opciones|alternatives|alternativas|"
    r"surface|api|ui|cli|jobs|events|access|privacy|data|migrations|"
    r"current|baseline|outcome|scope)\b",
    re.I,
)
APPROVAL_HEADER = re.compile(r"\b(?:approval|aprobaci|block|bloqueo)\b", re.I)
TABLE_DIVIDER = re.compile(r"\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*")
SHA = re.compile(r"(?<![\w-])[0-9a-f]{7,40}(?![\w-])")
SECRETS = {
    "private key": re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    "AWS key": re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"),
    "GitHub token": re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})"),
    "Stripe key": re.compile(r"\b[sr]k_live_[A-Za-z0-9]{16,}"),
    "Slack token": re.compile(r"\bxox[abeoprs]-[A-Za-z0-9-]{10,}"),
    "password in a URL": re.compile(r"\b[a-z][a-z0-9+]*://[^\s:/@`]+:(?!\*|<|\$|\{|x{3}|password@|pass@)[^\s:/@`]{4,}@"),
}
# A template placeholder, but not `${{ x }}`, `{{ x }}` or `style={{x}}`, which are code.
PLACEHOLDER = re.compile(r"(?<![$={])\{\{(?=[^\s{}]).*?\}\}")
HASH_COMMENTS = {".py", ".rb", ".sh", ".yml", ".yaml", ".toml", ".tf", ".ex", ".exs", ".r", ".pl", ".nix"}
DASH_COMMENTS = {".sql", ".lua", ".hs", ".elm"}
CODE_EXTS = {
    ".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".py", ".rb", ".go", ".rs",
    ".java", ".kt", ".cs", ".c", ".h", ".cpp", ".hpp", ".php", ".swift", ".scala", ".ex", ".exs",
    ".erl", ".hs", ".lua", ".sh", ".bash", ".zsh", ".sql", ".graphql", ".gql", ".proto", ".prisma",
    ".md", ".markdown", ".mdx", ".json", ".yaml", ".yml", ".toml", ".ini", ".xml", ".html", ".css",
    ".scss", ".vue", ".svelte", ".astro", ".tf", ".hcl", ".nix", ".zig", ".dart", ".clj", ".cljs",
}


# ---------------------------------------------------------------- git

class Repo:
    def __init__(self, path):
        self.root = Path(path).resolve()
        top = self.git("rev-parse", "--show-toplevel")
        self.has_git = top is not None
        if self.has_git:
            self.root = Path(top.strip()).resolve()
        self._commits = {}

    def git(self, *args, timeout=60):
        """Return stdout, or None when git is missing, fails or takes too long."""
        env = dict(os.environ, GIT_OPTIONAL_LOCKS="0", LC_ALL="C")
        try:
            run = subprocess.run(["git", "-C", str(self.root), "-c", "core.quotepath=off", *args],
                                 capture_output=True, timeout=timeout, env=env)
        except (OSError, subprocess.TimeoutExpired):
            return None
        return run.stdout.decode("utf-8", "replace") if run.returncode == 0 else None

    def commit(self, rev):
        """Return the full SHA of a commit, or None."""
        if rev not in self._commits:
            safe = isinstance(rev, str) and re.fullmatch(r"[\w./~^@-]+", rev) and not rev.startswith("-")
            out = self.git("rev-parse", "--verify", "--quiet", rev + "^{commit}") if safe else None
            self._commits[rev] = out.strip() if out else None
        return self._commits[rev]

    def is_ancestor(self, older, newer):
        """Return True when `older` is an ancestor of (or equal to) `newer`."""
        return bool(older and newer and self.git("merge-base", "--is-ancestor", older, newer) is not None)

    def changes(self, base, target):
        """Return {path: note} for the whole repository. A moved file appears under both paths."""
        out = self.git("diff", "--name-status", "-M", "-z", "--no-ext-diff", base, target)
        if out is None:
            return None
        parts, found = out.split("\0"), {}
        i = 0
        while i < len(parts) and parts[i]:
            kind = parts[i][0]
            if kind in "RC":
                old, new = parts[i + 1], parts[i + 2]
                if kind == "R":
                    found[old] = "moved to " + new
                found[new] = "moved from " + old if kind == "R" else "added"
                i += 3
            else:
                found[parts[i + 1]] = {"A": "added", "D": "deleted"}.get(kind, "changed")
                i += 2
        return found

    def uncommitted(self):
        out = self.git("status", "--porcelain", "-z", "--untracked-files=all") or ""
        parts, found, i = out.split("\0"), set(), 0
        while i < len(parts) and parts[i]:
            found.add(parts[i][3:])
            if parts[i][0] in "RC":
                i += 1
                found.add(parts[i])
            i += 1
        return found

    def files(self):
        out = self.git("ls-files", "-co", "--exclude-standard", "-z") if self.has_git else None
        if out is not None:
            return sorted({p for p in out.split("\0") if p})
        skip, found = {".git", "node_modules", "dist", "build", "target", "vendor", ".venv", "venv"}, []
        for folder, dirs, names in os.walk(self.root):
            dirs[:] = [d for d in dirs if d not in skip]
            found += [str((Path(folder) / n).relative_to(self.root)) for n in names]
        return sorted(found)

    def read(self, rel):
        path = self.root / rel
        try:
            if path.stat().st_size > 2_000_000:
                return ""
            data = path.read_bytes()
        except OSError:
            return ""
        return "" if b"\0" in data[:4096] else data.decode("utf-8", "replace")


# ---------------------------------------------------------------- Markdown

def scalar(raw):
    raw = raw.strip()
    if raw[:1] in ("'", '"'):
        end = raw.find(raw[0], 1)
        return raw[1:end] if end > 0 else raw[1:]
    raw = re.split(r"\s#", raw, maxsplit=1)[0].strip()
    if raw == "{}":
        return {}
    if raw.startswith("[") and raw.endswith("]"):
        return [scalar(x) for x in raw[1:-1].split(",") if x.strip()]
    return raw


def front_matter(text):
    """Read the small YAML subset that the templates use. Return (data or None, body, line offset)."""
    opening = re.match(r"^---[ \t]*\n", text)
    if not opening:
        return None, text, 0
    start = opening.end()
    end = re.search(r"^---[ \t]*$", text[start:], re.M)
    if not end:
        return None, text, 0
    head, body = text[start:start + end.start()], text[start + end.end():]
    data, key = {}, None
    for line in head.split("\n"):
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        item = line.strip()
        if item.startswith("- ") and key:
            if not isinstance(data[key], list):
                data[key] = []
            data[key].append(scalar(item[2:]))
        elif line[0] in " \t" and key and ":" in item:
            if not isinstance(data[key], dict):
                data[key] = {}
            name, value = item.split(":", 1)
            data[key][scalar(name)] = scalar(value)
        elif ":" in line:
            key, value = line.split(":", 1)
            key = key.strip()
            data[key] = scalar(value)
    return data, body, text[:start + end.end()].count("\n")


def blank(match):
    return re.sub(r"[^\n]", " ", match.group(0))


def without_fences(body):
    """Blank fenced blocks and comments, keep line numbers. Return (lines, Mermaid block lines without text)."""
    lines, out, fence, bare = body.split("\n"), [], None, []
    pending = None
    for number, line in enumerate(lines):
        if fence:
            closing = line.strip().lstrip("> ")
            if set(closing) == {fence[0]} and len(closing) >= len(fence):
                fence = None
            out.append("")
            continue
        mark = re.match(r"\s*(?:[-*+]\s+|\d+[.)]\s+|>\s*)*(`{3,}|~{3,})([^\n]*)", line)
        if mark and mark.group(1)[0] == "`" and "`" in mark.group(2):
            mark = None  # CommonMark: backtick fence info strings cannot contain backticks
        if pending is not None and line.strip():
            if line.lstrip().startswith("#") or mark:
                bare.append(pending)
            pending = None
        if mark:
            fence = mark.group(1)
            info = mark.group(2).strip()
            lang = info.split(None, 1)[0].lower() if info else ""
            if lang == "mermaid":
                pending = number
            out.append("")
            continue
        out.append(line)
    if pending is not None:
        bare.append(pending)
    text = re.sub(r"<!--.*?-->", blank, "\n".join(out), flags=re.S)
    return text.split("\n"), bare


def cells(line):
    line = line.strip()
    if not line.startswith("|"):
        return []
    return [c.strip() for c in re.split(r"(?<!\\)\|", line.strip("|"))]


def plain(cell):
    return cell.strip("`*_ ")


def spans(line):
    return [m.group(2).strip() for m in re.finditer(r"(?<!`)(`{1,2})(?!`)(.+?)(?<!`)\1(?!`)", line)]


def word_count(lines):
    """Count prose words, excluding inline code spans, link URLs and table dividers."""
    prose = []
    for line in lines:
        if TABLE_DIVIDER.fullmatch(line):
            continue
        cleaned = re.sub(r"(`{1,2}).+?\1", " ", line)
        cleaned = re.sub(r"\]\([^)]*\)", "]", cleaned)
        prose.append(cleaned)
    return len(re.findall(r"\w+", " ".join(prose)))


def slugs(text):
    lines, _ = without_fences(text)
    found, count = set(re.findall(r"""<a\s+(?:id|name)=["']([^"']+)""", text)), {}
    for line in lines:
        head = re.match(r"\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$", line)
        if head:
            title = re.sub(r"\[([^\]]*)\]\([^)]*\)|<[^>]+>", r"\1", head.group(1)).strip()
            found.add(re.sub(r"[^\w]+", "-", title.lower()).strip("-"))  # style of some site generators
            slug = re.sub(r"[^\w\- ]", "", title.lower()).strip().replace(" ", "-")
            seen = count.get(slug, 0)
            count[slug] = seen + 1
            found.add(f"{slug}-{seen}" if seen else slug)
    return found


class Doc:
    def __init__(self, text, prefix):
        self.text = text.lstrip("\ufeff").replace("\r\n", "\n")
        self.meta, self.body, self.offset = front_matter(self.text)
        self.lines, self.bare_diagrams = without_fences(self.body)
        self.prefix = prefix
        self.rules, self.other = self._sections()

    def get(self, key, default=None):
        return (self.meta or {}).get(key, default)

    def _sections(self):
        """Split into rules [(id, line, title, [(line, text)])] and the remaining lines."""
        head = re.compile(rf"\s{{0,3}}(#{{2,5}})\s+{re.escape(self.prefix)}[-_]({MOD_RE})[-_](\d+)\b(.*)")
        rules, other, level = [], [], 0
        for number, line in enumerate(self.lines, 1):
            start = head.match(line)
            heading = re.match(r"\s{0,3}(#{1,6})\s", line)
            if start:
                rule = canonical(self.prefix, start.group(2), start.group(3))
                rules.append((rule, number, start.group(4).strip(" :·-—."), []))
                level = len(start.group(1))
            elif heading and level and len(heading.group(1)) <= level:
                level = 0
            if level and not start:
                rules[-1][3].append((number, line))
            elif not start:
                other.append((number, line))
        return rules, other


def canonical(prefix, mod, number):
    return f"{prefix}-{mod}-{int(number):02d}"


def id_pattern(prefix):
    return re.compile(rf"(?<![A-Za-z0-9]){re.escape(prefix)}[-_]({MOD_RE})[-_](\d+)(?![0-9])")


def closure_rules(doc):
    """Return canonical rule IDs present in parsed closure rows (ignoring fenced blocks/comments)."""
    found = set()
    pat = re.compile(rf"{re.escape(doc.prefix)}[-_]({MOD_RE})[-_](\d+)\s*/\s*[A-Z]\d*")
    for line in doc.lines:
        row = cells(line)
        match = pat.fullmatch(plain(row[0])) if row else None
        if match:
            found.add(canonical(doc.prefix, match.group(1), match.group(2)))
    return found


def cited_paths(lines):
    found = set()
    for _, line in lines:
        for span in spans(line):
            path = re.sub(r"(?:#.*|:\d.*)$", "", span)
            if path and " " not in path and "://" not in path:
                found.add(path[2:] if path.startswith("./") else path)
    return found


def matching(paths, changed):
    return {c for c in changed for p in paths if c == p or (p.endswith("/") and c.startswith(p))}


# ---------------------------------------------------------------- check

class Report:
    def __init__(self, offset=0):
        self.items, self.offset = [], offset

    def add(self, kind, code, message, line=None):
        self.items.append((kind, code, message, line + self.offset if line else None))

    def error(self, *args):
        self.add("error", *args)

    def warn(self, *args):
        self.add("warning", *args)


def check(repo, path, prefix):
    text = path.read_text("utf-8", "replace")
    doc = Doc(text, prefix)
    report = Report(doc.offset)
    kind = doc.get("type")
    general_checks(repo, path, doc, report)
    if kind in ("brief", "record"):
        if kind == "brief":
            check_brief(repo, path, doc, report)
        else:
            check_record(repo, path, doc, report)
        check_ids(repo, path, doc, report)
    elif doc.rules:
        report.error("type", "the document defines rules but its front matter has no `type: brief` or `type: record`")
    return doc, report


def general_checks(repo, path, doc, report):
    for name, pattern in SECRETS.items():
        for found in pattern.finditer(doc.text):
            line = doc.text.count("\n", 0, found.start()) + 1
            report.items.append(("error", "secret", f"possible {name}. Remove it, and rotate it if it is real", line))
    managed = doc.get("type") in ("brief", "record")
    for key, value in (doc.meta or {}).items():
        if managed and "{{" in str(value):
            report.error("placeholder", f"front matter `{key}` still has a placeholder")
    own_slugs = None
    for number, line in enumerate(doc.lines, 1):
        for span in spans(line):
            check_citation(repo, span, number, report)
            if managed and PLACEHOLDER.search(span):
                report.warn("placeholder", f"`{span}` looks like a placeholder. Ignore this if it is quoted on purpose", number)
        prose = re.sub(r"(`{1,2}).+?\1", blank, line)
        if managed and PLACEHOLDER.search(prose):
            report.error("placeholder", "unresolved placeholder", number)
        if re.search(r"\bTBD\b|\bTODO:|\bFIXME\b", prose):
            report.warn("unfinished", "unfinished marker. Fill it or move it to the open questions", number)
        for link in re.finditer(r"\]\(\s*<?((?:[^()\s<>]|\([^()\s]*\))+)>?(?:\s+[\"'][^)]*)?\s*\)", prose):
            target = urllib.parse.unquote(link.group(1))
            if re.match(r"[a-zA-Z][\w+.-]*:|//|\?|\[", target):
                continue
            name, _, anchor = target.partition("#")
            name = name.split("?")[0]
            if name.startswith("/") and not re.search(r"\.(md|markdown)$", name, re.I):
                continue  # an address of the published site, not a file
            file = link_target(repo, path, name)
            if not file:
                report.error("link", f"{target} does not exist", number)
            elif anchor and file.suffix.lower() in (".md", ".markdown"):
                if name:
                    known = slugs(file.read_text("utf-8", "replace"))
                else:
                    known = own_slugs = own_slugs or slugs(doc.body)
                if anchor.lower() not in {s.lower() for s in known}:
                    report.error("link", f"no heading for #{anchor} in {name or 'this document'}", number)
    for number in doc.bare_diagrams:
        report.warn("diagram", "add a text explanation right below the diagram", number + 1)


def link_target(repo, path, name):
    """Return the linked file, or None. Site generators allow links without `.md` or with `.html`."""
    if not name:
        return path
    bases, rel = [path.parent], name.lstrip("/")
    if name.startswith("/"):  # from the root of the repository or of the site's folder
        bases = [repo.root] + [p for p in path.parents if repo.root in p.parents]
    for base in bases:
        for option in (rel, rel + ".md", re.sub(r"\.html$", ".md", rel), rel.rstrip("/") + "/index.md"):
            file = (base / option).resolve()
            if file.exists():
                return file
    return None


def check_citation(repo, span, number, report):
    line_cite = re.fullmatch(r"([^\s:#]+\.[A-Za-z]\w*)(?::\d+(?:[-:]\d+)*|#L\d+(?:-L?\d+)?)", span)
    if line_cite and ("/" in line_cite.group(1) or (repo.root / line_cite.group(1)).is_file()):
        report.error("line-number", f"`{span}` cites a line. Cite a symbol, or a named constraint or key", number)
        return
    cite = re.fullmatch(r"([^\s#]+)#([^#]+)", span)
    if not cite or "://" in span:
        return
    rel, symbol = cite.group(1), cite.group(2).strip()
    file = (repo.root / rel).resolve()
    if repo.root not in file.parents:
        report.error("citation", f"`{span}` points outside the repository", number)
        return
    if not file.is_file():
        ext = Path(rel).suffix.lower()
        if "/" in rel:
            first_part = rel.lstrip("./").split("/", 1)[0]
            is_issue_ref = bool(re.fullmatch(r"\d+", symbol)) and not ext
            looks_like_path = ext in CODE_EXTS or (repo.root / first_part).is_dir()
            if is_issue_ref or not looks_like_path:
                return
        elif ext not in CODE_EXTS:
            return
        report.error("citation", f"{rel} does not exist", number)
        return
    text = file.read_text("utf-8", "replace")
    if file.suffix.lower() in (".md", ".markdown"):
        titles = [t.strip().lower() for t in re.findall(r"^\s{0,3}#{1,6}\s+(.*)$", text, re.M)]
        if symbol.lower() not in slugs(text) and symbol.lower() not in titles:
            report.error("citation", f"no heading `{symbol}` in {rel}", number)
        return
    parts = [p for p in re.split(r"\.|::|\(\)", symbol) if p]
    if not parts or not has_symbols(parts, text):
        report.error("citation", f"`{symbol}` does not appear in {rel}", number)
    elif not has_symbols(parts, without_comments(text, file.suffix.lower())):
        report.warn("citation", f"`{symbol}` appears only in comments of {rel}", number)


def has_symbols(parts, text):
    return all(re.search(rf"(?<![\w$]){re.escape(p)}(?![\w$])", text) for p in parts)


def without_comments(text, suffix):
    marks = ("#",) if suffix in HASH_COMMENTS else ("--",) if suffix in DASH_COMMENTS else ("//", "/*", "*")
    return "\n".join(line for line in text.split("\n") if not line.lstrip().startswith(marks))


def check_meta(repo, doc, report, keys, statuses, commit_key, date_key, no_commit):
    for key in keys:
        if doc.get(key) in (None, "", []):
            report.error("front-matter", f"`{key}` is missing. Write `unknown` if nothing shows it")
    status = doc.get("status")
    if status and status not in statuses:
        report.error("status", f"`{status}` is not one of {', '.join(statuses)}")
    date = doc.get(date_key)
    if date and date != "unknown":
        try:
            datetime.date.fromisoformat(str(date))
        except ValueError:
            if "{{" not in str(date):
                report.error("date", f"`{date_key}` must be YYYY-MM-DD or unknown")
    commit = doc.get(commit_key)
    if commit and commit not in no_commit and "{{" not in str(commit):
        if not repo.has_git:
            report.warn("commit", f"no git repository here, so `{commit_key}` was not checked")
        elif not repo.commit(commit):
            report.error("commit", f"`{commit_key}` {commit} is not in this repository. Fetch it, or recheck every rule")


def check_brief(repo, path, doc, report):
    check_meta(repo, doc, report, BRIEF_KEYS, BRIEF_STATUS, "baseline", "updated", ("unknown", "greenfield"))
    status = doc.get("status")
    if not doc.rules:
        report.error("rules", "the brief defines no rule")
    rule_lines = {n for _, _, _, sec in doc.rules for n, _ in sec}
    closed, heading, table_headers = {}, "", []
    closure_pat = re.compile(rf"{re.escape(doc.prefix)}[-_]({MOD_RE})[-_](\d+)\s*/\s*([A-Z]\d*)")
    for number, line in enumerate(doc.lines, 1):
        h = re.match(r"\s{0,3}#{1,6}\s+(.*)", line)
        if h:
            heading, table_headers = h.group(1), []
            continue
        row = cells(line)
        if not row:
            table_headers = []
            continue
        if TABLE_DIVIDER.fullmatch(line):
            continue
        if not table_headers:
            table_headers = [plain(c) for c in row]
            if not closure_pat.fullmatch(plain(row[0])):
                continue
        found = closure_pat.fullmatch(plain(row[0]))
        if found:
            key = (canonical(doc.prefix, found.group(1), found.group(2)), found.group(3))
            result = [plain(c) for c in row if plain(c) in DISPOSITIONS]
            if result:
                closed[key] = (result[0], number, line)
            else:
                report.error("closure", f"{key[0]} / {key[1]} needs one of {', '.join(DISPOSITIONS)}", number)
        elif status in ("approved", "implemented", "shipped") and number not in rule_lines:
            in_non_question = bool(NON_QUESTION_SECTION.search(heading))
            approval_cols = {i for i, hdr in enumerate(table_headers) if APPROVAL_HEADER.search(hdr)}
            for idx, cell in enumerate(row):
                if plain(cell) == "blocking":
                    if approval_cols:
                        if idx in approval_cols:
                            report.error("approval", "a blocking question is still open", number)
                            break
                    elif not in_non_question:
                        report.error("approval", "a blocking question is still open", number)
                        break
    if status in ("approved", "implemented", "shipped") and doc.get("approved_by") in EMPTY:
        report.error("approval", f"status is {status} but `approved_by` names nobody")
    known = set()
    for rule, number, _, section in doc.rules:
        cases = []
        for _, line in section:
            row = cells(line)
            match = CASE_LABEL.match(plain(row[0])) if row else None
            if match:
                cases.append(match.group(1))
        if len(set(cases)) < 2:
            report.error("cases", f"{rule} needs a table with at least two cases, A and B", number)
        if len(set(cases)) < len(cases):
            report.error("cases", f"{rule} repeats a case label", number)
        known |= {(rule, c) for c in cases}
    for rule, case in sorted(set(closed) - known):
        report.error("closure", f"{rule} / {case} is not a case of this brief", closed[(rule, case)][1])
    if status in ("superseded", "retired"):
        for (rule, case), (result, number, _) in sorted(closed.items()):
            if result not in CLOSED:
                report.error("closure", f"{rule} / {case} is {result}, so the brief cannot be {status}", number)
        if status == "superseded" and not re.search(r"\]\([^)]+\)", "\n".join(doc.lines)):
            report.error("closure", "status is superseded; link the approved replacement brief")
        return
    if status not in ("implemented", "shipped"):
        return
    delivered = repo.commit(doc.get("delivered"))
    if repo.has_git and not delivered:
        report.error("delivery", f"status is {status} but `delivered` is not a commit in this repository")
    if status == "shipped" and doc.get("release") in EMPTY:
        report.error("delivery", "status is shipped but `release` has no evidence. Without it the highest status is implemented")
    for rule, case in sorted(known):
        result, number, line = closed.get((rule, case), (None, None, ""))
        if result not in CLOSED:
            report.error("closure", f"{rule} / {case} is {result or 'missing from the closure table'}, so the brief stays approved", number)
        elif result == "verified" and delivered and delivered not in {repo.commit(s) for s in SHA.findall(line)}:
            report.error("closure", f"{rule} / {case} is verified, but not at the delivered commit", number)
    if known and not any(r == "verified" for r, _, _ in closed.values()):
        report.error("closure", "no case was verified. Use superseded or retired")


def row_label(row):
    if len(row) > 1 and row[1] in LABELS:
        return row[1]
    return next((c for c in row if c in LABELS), None)


def check_record(repo, path, doc, report):
    check_meta(repo, doc, report, RECORD_KEYS, RECORD_STATUS, "commit", "reviewed", ("unknown",))
    if doc.get("coverage") not in ("full", "partial", None):
        report.error("front-matter", "`coverage` must be full or partial")
    names = {r[0] for r in doc.rules}
    reviews = doc.get("rule_reviews") or {}
    if not isinstance(reviews, dict):
        report.error("front-matter", "`rule_reviews` must map each rule ID to a commit")
        reviews = {}
    for rule, commit in reviews.items():
        if rule not in names:
            report.error("front-matter", f"`rule_reviews` names {rule}, which this record does not define")
        if repo.has_git and not repo.commit(commit):
            report.error("commit", f"`rule_reviews` {rule}: {commit} is not in this repository")
    retired = retired_ids(doc)
    for rule in retired:
        if not re.search(rf"(?<!\w){re.escape(rule)}(?!\d)", doc.body):
            report.error("retired", f"{rule} is in `retired_ids` without a reason in the text")
    contradicted = []
    for rule, number, _, section in doc.rules:
        rows = [(n, line, [plain(c) for c in cells(line)]) for n, line in section if cells(line)]
        labelled = [(n, line, lbl) for n, line, row in rows if (lbl := row_label(row))]
        if not labelled:
            report.error("evidence", f"{rule} needs a table whose rows are labelled {', '.join(LABELS)}", number)
        if not any("#" in s for _, line in section for s in spans(line)):
            report.warn("evidence", f"{rule} cites no `path#Symbol`", number)
        for n, line, label in labelled:
            if label == "contradicted":
                contradicted.append(rule)
            if label != "tested":
                continue
            commits = [c for c in map(repo.commit, SHA.findall(line)) if c]
            if repo.has_git and not commits:
                report.error("evidence", f"{rule}: a tested case must name the commit where the test passed", n)
            elif repo.has_git:
                base = repo.commit(reviews.get(rule) or doc.get("commit"))
                if base:
                    code = {p for p in cited_paths(section)}
                    stale = None
                    for c in commits:
                        if repo.is_ancestor(base, c):
                            stale = set()
                            break
                        diff = matching(code, repo.changes(c, base) or {})
                        if not diff:
                            stale = set()
                            break
                        stale = diff if stale is None else stale
                    if stale:
                        report.warn("stale-test", f"{rule}: {', '.join(sorted(stale))} changed after the test passed. "
                                    "Run it again, or explain why the change does not matter", n)
    if doc.get("status") != "current":
        return
    if not repo.commit(doc.get("commit")):
        report.error("status", "a current record needs a commit from this repository")
    if reviews:
        report.error("status", "some rules were reviewed at another commit, so the record is a draft until the whole scope is reviewed")
    if contradicted:
        report.error("status", f"{', '.join(sorted(set(contradicted)))} is contradicted, so the record is a draft")
    own = {str(path.relative_to(repo.root))} if repo.root in path.parents else set()
    cited = cited_paths(enumerate(doc.lines)) - own
    dirty = matching(cited, repo.uncommitted()) if repo.has_git else set()
    if dirty:
        report.error("status", f"uncommitted changes in {', '.join(sorted(dirty))}, so the record is a draft")
    if repo.commit(doc.get("commit")):
        moved = matching(cited, repo.changes(doc.get("commit"), "HEAD") or {})
        if moved:
            report.warn("drift", f"cited files changed since the recorded commit: {', '.join(sorted(moved))}. Run `affected`")


def retired_ids(doc):
    value = doc.get("retired_ids") or []
    value = [value] if isinstance(value, str) else list(value)
    found = [id_pattern(doc.prefix).fullmatch(str(v)) for v in value]
    return [canonical(doc.prefix, m.group(1), m.group(2)) for m in found if m]


def check_ids(repo, path, doc, report):
    seen = set()
    for rule, number, _, _ in doc.rules:
        if rule in seen:
            report.error("duplicate-id", f"{rule} is defined twice in this document", number)
        seen.add(rule)
    kind, status = doc.get("type"), doc.get("status")
    closed_in_doc = closure_rules(doc) if kind == "brief" else set()
    skills = skill_folders(repo)
    for rel in repo.files():
        if not rel.endswith((".md", ".markdown")) or in_folders(rel, skills):
            continue
        same = (repo.root / rel).resolve() == path.resolve()
        other = doc if same else Doc(repo.read(rel), doc.prefix)
        if other.get("type") == "record":
            reused = seen & set(retired_ids(other))
            if kind == "record" or status in ("draft", "approved"):
                for rule in sorted(reused):
                    if kind == "brief" and rule in closed_in_doc:
                        continue
                    report.error("retired-id", f"{rule} was retired in {rel}. Never reuse an ID")
        if same or other.get("type") != kind:
            continue
        shared = {r[0]: r[2] for r in other.rules if r[0] in seen}
        for rule, title in sorted(shared.items()):
            if kind == "record" and "retired" not in (status, other.get("status")):
                report.error("duplicate-id", f"{rule} is also defined in {rel}. Keep one owner and link it")
            mine = next(r[2] for r in doc.rules if r[0] == rule)
            if kind == "brief" and status in ("draft", "approved") and other.get("status") in ("draft", "approved") and title != mine:
                report.warn("duplicate-id", f"{rule} has another title in {rel}, which is also open. Check that it is the same rule")


# ---------------------------------------------------------------- ids

def skill_folders(repo):
    """Folders of installed skills. Their example IDs are not rules of the project."""
    found = {str(Path(f).parent) for f in repo.files() if Path(f).name == "SKILL.md"}
    own = Path(__file__).resolve().parent.parent
    if repo.root in own.parents:
        found.add(str(own.relative_to(repo.root)))
    return found - {"."}


def in_folders(rel, folders):
    return any(rel.startswith(f + "/") for f in folders)


def inventory(repo, prefix):
    """Return ({(mod, number): places}, retired ids, reasons why the list may be incomplete)."""
    pattern, used, retired, gaps = id_pattern(prefix), {}, {}, []
    skills = skill_folders(repo)
    for rel in repo.files():
        if in_folders(rel, skills) or prefix not in (text := repo.read(rel)):
            continue
        for found in pattern.finditer(text):
            used.setdefault((found.group(1), int(found.group(2))), set()).add(rel)
        if rel.endswith((".md", ".markdown")):
            doc = Doc(text, prefix)
            if doc.get("type") == "record":
                for rule in retired_ids(doc):
                    retired[rule] = rel
    if not repo.has_git:
        return used, retired, ["there is no git history here"]
    if (repo.git("rev-parse", "--is-shallow-repository") or "").strip() == "true":
        gaps.append("this is a shallow clone")
    if repo.commit("HEAD") is None:
        return used, retired, gaps
    regex = rf"{prefix}[-_]{MOD_RE}[-_][0-9]+"
    log = repo.git("log", "--all", "--full-history", "-m", "-p", "-U0", "--no-color", "--no-ext-diff", "--no-textconv",
                   "--format=", "-G" + regex, "--", "*.md", "*.markdown", "*[tT]est*", "*[sS]pec*", timeout=120)
    if log is None:
        gaps.append("the search of the git history did not finish")
    current = ""
    for line in (log or "").split("\n"):
        if line.startswith(("--- a/", "+++ b/")):
            current = line[6:]
        elif line.startswith(("+", "-")) and not in_folders(current, skills):
            for found in pattern.finditer(line):
                used.setdefault((found.group(1), int(found.group(2))), {"git history"})
    for found in pattern.finditer(repo.git("log", "--all", "--format=%B", "-E", "--grep=" + regex) or ""):
        used.setdefault((found.group(1), int(found.group(2))), {"commit messages"})
    return used, retired, gaps


def show_ids(repo, mod, prefix, as_json=True):
    used, retired, gaps = inventory(repo, prefix)
    mods = [mod] if mod else sorted({m for m, _ in used})
    if as_json:
        modules = {}
        for name in mods:
            numbers = sorted(n for m, n in used if m == name)
            entries = [{
                "id": canonical(prefix, name, n),
                "retired_in": retired.get(canonical(prefix, name, n)),
                "places": sorted(used[(name, n)]),
            } for n in numbers]
            following = canonical(prefix, name, (numbers[-1] if numbers else 0) + 1)
            modules[name] = {"used": entries, "next": following}
        print(json.dumps({
            "command": "ids",
            "prefix": prefix,
            "provisional": bool(gaps),
            "gaps": gaps,
            "modules": modules,
        }, indent=2))
        return 1 if gaps else 0
    for name in mods:
        numbers = sorted(n for m, n in used if m == name)
        for number in numbers if mod else []:
            rule = canonical(prefix, name, number)
            places = sorted(used[(name, number)])
            more = f" and {len(places) - 4} more" if len(places) > 4 else ""
            print(f"{rule}  {'retired in ' + retired[rule] if rule in retired else ', '.join(places[:4]) + more}")
        following = canonical(prefix, name, (numbers[-1] if numbers else 0) + 1)
        print(f"next: {following}" + (f"  PROVISIONAL: {'; '.join(gaps)}" if gaps else ""))
    if not mods:
        print("no rule IDs found" + (f"  INCOMPLETE: {'; '.join(gaps)}" if gaps else ""))
    return 1 if gaps else 0


# ---------------------------------------------------------------- scope and notes

# Below this size one agent reads the module faster than it can brief readers and wait for them.
FAN_OUT_LINES = 4000
LANE_LINES = 3000
MAX_LANES = 4
TEST_NAME = re.compile(r"(?:^|[._-])(?:tests?|specs?)(?=[._-]|$)", re.I)
TEST_FOLDER = re.compile(r"(?:^|/)(?:__tests__|tests?|specs?)/", re.I)
LOCK_FILES = {"package-lock.json", "pnpm-lock.yaml", "npm-shrinkwrap.json", "composer.lock"}
RISKS = ("money", "access", "data", "contract", "migration")
KINDS = RISKS + ("flow", "other")
NOTE_KEYS = ("claim", "kind", "source", "quote", "test", "asserts", "gap")


def is_env_file(rel):
    name = Path(rel).name.lower()
    return name.startswith(".env") and name not in (".env.schema", ".env-example")


def is_test(rel):
    return bool(TEST_FOLDER.search(rel) or TEST_NAME.search(Path(rel).stem))


def subject_of(rel):
    """Return the name that a source file and its test share: `orders` for `test_orders.py`."""
    return TEST_NAME.sub("", Path(rel).stem).strip("._-").lower()


def in_repo(repo, raw):
    """Return the path relative to the repository, or None when it is outside."""
    path = Path(raw).resolve()
    if path != repo.root and repo.root not in path.parents:
        return None
    return path.relative_to(repo.root).as_posix()


def scope(repo, raw_paths, lanes=None):
    folders = []
    for raw in raw_paths:
        rel = in_repo(repo, raw)
        if rel is None or not Path(raw).exists():
            raise SystemExit2(f"not a path in this repository: {raw}")
        folders.append(rel)

    def inside(rel):
        return any(f == "." or rel == f or rel.startswith(f + "/") for f in folders)

    everything = [f for f in repo.files() if not is_env_file(f) and not (repo.root / f).is_symlink()]
    code = [f for f in everything if Path(f).name not in LOCK_FILES
            and (Path(f).suffix.lower() in CODE_EXTS or Path(f).name == ".env.schema")
            and Path(f).suffix.lower() not in (".md", ".markdown", ".mdx")]
    names = {subject_of(f) for f in code if inside(f) and not is_test(f)}
    chosen = [f for f in code if inside(f) or (is_test(f) and subject_of(f) in names)]
    lines, unread = {}, []
    for f in chosen:
        text = repo.read(f)
        if text:
            lines[f] = text.count("\n") + 1
        elif (repo.root / f).is_file() and (repo.root / f).stat().st_size:
            unread.append(f)
    if not lines:
        raise SystemExit2("no readable source files in that scope")
    docs = []
    for f in everything:
        if not f.endswith((".md", ".markdown")):
            continue
        doc = Doc(repo.read(f), "RN")
        if inside(f) or matching(cited_paths(enumerate(doc.lines)), set(lines)):
            docs.append({"path": f, "type": doc.get("type"), "status": doc.get("status")})
    dirty = repo.uncommitted() if repo.has_git else set()
    total = sum(lines.values())
    print(json.dumps({
        "command": "scope",
        "commit": repo.commit("HEAD"),
        "uncommitted": sorted(dirty & set(lines)),
        "lines": total,
        "files": [{"path": f, "lines": n, "test": is_test(f)} for f, n in sorted(lines.items())],
        "unreadable": unread,
        "docs": docs,
        "lanes": split(lines, lanes) if (total > FAN_OUT_LINES if lanes is None else lanes) else [],
    }, indent=1))
    return 0


def split(lines, wanted=None):
    """Group files into `wanted` lanes, or at most MAX_LANES, of similar size. A test stays with the file it tests."""
    units, homes = {}, {}
    for f in sorted(lines, key=lambda f: (is_test(f), f)):
        home = homes.get(subject_of(f)) if is_test(f) else None
        if not is_test(f):
            homes.setdefault(subject_of(f), f)
        units.setdefault(home or f, []).append(f)
    total = sum(lines.values())
    count = min(wanted or min(MAX_LANES, -(-total // LANE_LINES)), len(units))
    groups, done = [[] for _ in range(count)], 0
    for home in sorted(units):  # neighbours in the tree stay together
        size = sum(lines[f] for f in units[home])
        groups[min(count - 1, int((done + size / 2) * count / total))] += units[home]
        done += size
    groups = [g for g in groups if g]
    return [{"id": f"L{i}", "lines": sum(lines[f] for f in g), "files": g} for i, g in enumerate(groups, 1)]


def squeeze(text):
    return re.sub(r"\s+", " ", text).strip()


def note_errors(repo, note):
    if not isinstance(note, dict):
        return ["is not an object"]
    missing = [k for k in NOTE_KEYS if not isinstance(note.get(k), str) or not note[k].strip()]
    if missing:
        return [f"needs text in {', '.join(missing)}. Write `none` when there is nothing"]
    found = []
    if note["kind"] not in KINDS:
        found.append(f"kind must be one of {', '.join(KINDS)}")
    if any(p.search(" ".join(note[k] for k in NOTE_KEYS)) for p in SECRETS.values()):
        return ["contains a possible secret, so it was withheld"]
    pairs = [("source", "quote")] + ([("test", "asserts")] if note["test"] != "none" else [])
    for where, words in pairs:
        rel, _, symbol = note[where].partition("#")
        file = (repo.root / rel).resolve()
        if repo.root not in file.parents or not file.is_file() or is_env_file(file.name):
            found.append(f"{where}: {rel} is not a readable file in this repository")
            continue
        if where == "source":
            report = Report()
            check_citation(repo, note[where], None, report)
            found += [f"source: {message}" for kind, _, message, _ in report.items if kind == "error"]
            if not symbol:
                found.append("source needs `path#Symbol`")
        quote = squeeze(note[words])
        if len(quote) < 12:
            found.append(f"{words} is too short to prove anything. Copy the whole statement")
        elif quote not in squeeze(repo.read(rel)):
            found.append(f"{words} is not in {rel}")
    return found


def notes(repo, folder):
    """Check every reader's notes against the code, then print the good ones in one list."""
    def load(file):
        if file.is_symlink() or not file.is_file():
            raise ValueError("no such file")
        return json.loads(file.read_text("utf-8"))

    try:
        lanes = load(folder / "scope.json")["lanes"]
        plan = {lane["id"]: lane["files"] for lane in lanes}
    except (ValueError, KeyError, TypeError) as problem:
        raise SystemExit2(f"cannot read the lanes in {folder / 'scope.json'}: {problem}")
    good, errors, gaps = [], {}, {}
    for lane, files in plan.items():
        try:
            report = load(folder / f"{lane}.json")
            if not isinstance(report, dict) or not isinstance(report.get("notes"), list):
                raise ValueError("needs an object with a `notes` list")
            read = report.get("read")
            if not isinstance(read, list) or not all(isinstance(f, str) for f in read):
                raise ValueError("needs a `read` list of paths")
        except ValueError as problem:
            errors[lane] = [str(problem)]
            gaps[lane] = files
            continue
        for number, note in enumerate(report["notes"], 1):
            problems = note_errors(repo, note)
            if problems:
                errors.setdefault(lane, []).extend(f"note {number}: {p}" for p in problems)
            else:
                good.append({"lane": lane, **{k: note[k] for k in NOTE_KEYS}})
        missed = sorted(set(files) - set(read))
        if missed:
            gaps[lane] = missed
    good.sort(key=lambda n: (KINDS.index(n["kind"]), n["source"]))
    print(json.dumps({
        "command": "notes",
        "ok": not errors and not gaps,
        "errors": errors,
        "unread": gaps,
        "read_yourself": sorted({n["source"] for n in good if n["kind"] in RISKS}),
        "notes": good,
    }, indent=1, ensure_ascii=False))
    return 1 if errors or gaps else 0


# ---------------------------------------------------------------- affected

def affected(repo, path, target, prefix, as_json=True):
    doc = Doc(path.read_text("utf-8", "replace"), prefix)
    if doc.get("type") != "record":
        raise SystemExit2("affected needs a document with `type: record`")
    if not repo.has_git or not repo.commit(target):
        raise SystemExit2(f"cannot read revision {target}. Review every rule by hand")
    reviews = doc.get("rule_reviews") or {}
    reviews = reviews if isinstance(reviews, dict) else {}
    groups = {}
    for rule, _, _, section in doc.rules:
        groups.setdefault(reviews.get(rule) or doc.get("commit"), []).append((rule, section))
    groups.setdefault(doc.get("commit"), []).append(("other sections", doc.other))
    dirty = repo.uncommitted() if repo.commit(target) == repo.commit("HEAD") else set()
    own = str(path.resolve().relative_to(repo.root)) if repo.root in path.resolve().parents else ""
    everything, cited, work, baselines = {}, cited_paths(enumerate(doc.lines)), False, []
    target_sha = repo.commit(target)
    for base, sections in groups.items():
        changed = repo.changes(base, target) if repo.commit(base) else None
        if changed is None:
            work = True
            baselines.append({"commit": base, "missing": True, "changed_count": 0,
                              "sections": [{"name": name, "recheck": True, "notes": ["baseline not in repository"]} for name, _ in sections]})
            continue
        for p, note in changed.items():
            notes = everything.setdefault(p, [])
            if note not in notes:
                notes.append(note)
        sec_out = []
        for name, section in sections:
            paths = cited_paths(section)
            notes = [f"{p} ({changed[p]})" for p in sorted(matching(paths, changed))]
            notes += [f"{p} (uncommitted)" for p in sorted(matching(paths, dirty))]
            if any("contradicted" in [plain(c) for c in cells(line)] for _, line in section):
                notes.append("unresolved contradiction")
            work = work or bool(notes)
            sec_out.append({"name": name, "recheck": bool(notes), "notes": notes})
        baselines.append({"commit": base, "missing": False, "changed_count": len(changed), "sections": sec_out})
    all_changed = set(everything) | dirty
    rest_paths = sorted(p for p in all_changed - matching(cited, all_changed) if p != own and not is_managed(repo, p, prefix))
    uncited = []
    for p in rest_paths:
        notes = list(everything.get(p, []))
        if p in dirty and "uncommitted" not in notes:
            notes.append("uncommitted")
        uncited.append({"path": p, "notes": notes})
    if uncited:
        work = True
    if as_json:
        print(json.dumps({
            "command": "affected",
            "target": target_sha,
            "work": work,
            "baselines": baselines,
            "uncited": uncited,
        }, indent=2))
        return 1 if work else 0
    print(f"target {target_sha[:12]}")
    for entry in baselines:
        if entry["missing"]:
            names = ", ".join(s["name"] for s in entry["sections"])
            print(f"baseline {entry['commit']}: not in this repository. Recheck: {names}")
            continue
        print(f"baseline {entry['commit']}: {entry['changed_count']} paths changed")
        for s in entry["sections"]:
            suffix = f": {', '.join(s['notes'])}" if s["notes"] else ""
            print(f"  {'RECHECK' if s['recheck'] else 'same   '} {s['name']}{suffix}")
    if uncited:
        print("not cited, but callers, policies, configuration, versions or new behavior may matter:")
        print("\n".join(f"  {u['path']} ({', '.join(u['notes'])})" for u in uncited[:100]))
        if len(uncited) > 100:
            print(f"  and {len(uncited) - 100} more")
    return 1 if work else 0


def is_managed(repo, rel, prefix):
    """Briefs and records describe the code. A change in them does not change what the code does."""
    return rel.endswith((".md", ".markdown")) and Doc(repo.read(rel), prefix).get("type") in ("brief", "record")


class SystemExit2(Exception):
    pass


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=("check", "ids", "affected", "scope", "notes"))
    parser.add_argument("subjects", nargs="*", metavar="subject")
    parser.add_argument("--repo", default=".")
    parser.add_argument("--prefix", default="RN")
    parser.add_argument("--target", default="HEAD")
    parser.add_argument("--lanes", type=int)
    parser.add_argument("--text", action="store_false", dest="as_json")
    args = parser.parse_args()
    args.subject = args.subjects[0] if args.subjects else None
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    try:
        if not re.fullmatch(r"[A-Z][A-Z0-9]*", args.prefix):
            raise SystemExit2("--prefix must be capital letters")
        repo = Repo(args.repo)
        if args.command == "scope":
            if not args.subjects:
                raise SystemExit2("scope needs at least one path")
            if args.lanes is not None and args.lanes < 0:
                raise SystemExit2("--lanes must be 0 or more")
            return scope(repo, args.subjects, args.lanes)
        if len(args.subjects) > 1:
            raise SystemExit2(f"{args.command} takes one argument")
        if args.command == "notes":
            if not Path(args.subject or "").is_dir() or not args.subject:
                raise SystemExit2(f"folder not found: {args.subject}")
            return notes(repo, Path(args.subject))
        if args.command == "ids":
            if args.subject and not re.fullmatch(MOD_RE, args.subject):
                raise SystemExit2("the module code must be 2 to 6 uppercase letters or digits starting with a letter")
            return show_ids(repo, args.subject, args.prefix, args.as_json)
        path = Path(args.subject or "")
        if not path.is_file():
            raise SystemExit2(f"file not found: {args.subject}")
        if args.command == "affected":
            return affected(repo, path, args.target, args.prefix, args.as_json)
        doc, report = check(repo, path.resolve(), args.prefix)
        ordered = sorted(report.items, key=lambda i: (i[0], i[3] or 0))
        words = word_count(doc.lines)
        limits = {"brief": 900, "record": 2000}
        limit = limits.get(doc.get("type"))
        rule_limit = 25 if doc.get("type") == "record" else None
        errors = sum(i[0] == "error" for i in ordered)
        if args.as_json:
            print(json.dumps({
                "command": "check",
                "path": str(args.subject),
                "type": doc.get("type"),
                "errors": errors,
                "warnings": len(ordered) - errors,
                "rules": len(doc.rules),
                "rule_target": rule_limit,
                "words": words,
                "word_target": limit,
                "findings": [{"kind": k, "code": c, "line": ln, "message": m} for k, c, m, ln in ordered],
            }, indent=2))
            return 1 if errors else 0
        for kind, code, message, line in ordered:
            print(f"{kind}  {code}  {'line ' + str(line) + ': ' if line else ''}{message}")
        size = f"{words} words" + (f" (target {limit})" if limit else "")
        print(f"{errors} errors, {len(ordered) - errors} warnings, {len(doc.rules)} rules, {size}")
        return 1 if errors else 0
    except SystemExit2 as problem:
        print(problem, file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
