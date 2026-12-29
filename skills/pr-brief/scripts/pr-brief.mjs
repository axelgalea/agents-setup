#!/usr/bin/env node
/**
 * Usage: node scripts/pr-brief.mjs
 *
 * Runs in the current git work tree and writes one JSON object to stdout.
 * Errors and blockers go to stderr. Exit 0 on success, 1 on a blocker.
 *
 * Output shape:
 * {
 *   schemaVersion: 1,
 *   ok: boolean,
 *   blocker: null | { code, message },
 *   branch: string | null,
 *   remote: null | { name, url, detectedFrom },
 *   defaultBranch: null | { name, ref, detectedFrom },
 *   mergeBase: string | null,
 *   prUrl: string | null,
 *   prUrlSource: "gh" | "glab" | null,
 *   commits: [{ hash, shortHash, subject, author, date }],
 *   diff: {
 *     entries: [{ path, additions, deletions, binary, bucket }],
 *     buckets: { app, tests, docs, config, other },
 *     totals: { files, additions, deletions, lines }
 *   }
 * }
 *
 * remote.detectedFrom: "upstream", "origin", or "first".
 * defaultBranch.detectedFrom: "symbolic-ref", "ls-remote-symref", "gh", or "glab".
 * blocker.code: "not-a-git-repo", "remote-not-found", "default-branch-not-found",
 *   "merge-base-not-found", or "git-command-failed".
 *
 * Buckets use the first matching rule:
 *   tests: a path segment test, tests, __tests__, spec, specs, e2e, or a test/spec file name.
 *   docs: top folder docs, doc, scripts, or a markdown/text file, README, LICENSE, CHANGELOG.
 *   config: top folder config, configs, .config, .github, .gitlab, .circleci, ci, or
 *           a top-level config file (.json, .yaml, .toml, Makefile, Dockerfile, *.config.*).
 *   app: top folder src, app, apps, lib, libs, packages, cmd, internal, pkg, or a source extension.
 *   other: everything else.
 */
import { spawnSync } from "node:child_process";

const GIT_ENV = { ...process.env, GIT_PAGER: "cat", LC_ALL: "C" };
const MAX_BUFFER = 64 * 1024 * 1024;

function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    env: GIT_ENV,
    maxBuffer: MAX_BUFFER,
    stdio: ["ignore", "pipe", "pipe"]
  });
  if (result.error) {
    return { ok: false, notFound: result.error.code === "ENOENT", stdout: "", stderr: "" };
  }
  return {
    ok: result.status === 0,
    notFound: false,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? ""
  };
}

function git(cwd, ...args) {
  return run("git", ["-c", "core.quotepath=false", "-c", "color.ui=false", ...args], cwd);
}

function emptyBucket() {
  return { files: 0, additions: 0, deletions: 0, lines: 0 };
}

function emptyBuckets() {
  return {
    app: emptyBucket(),
    tests: emptyBucket(),
    docs: emptyBucket(),
    config: emptyBucket(),
    other: emptyBucket()
  };
}

function emptyDiff() {
  return { entries: [], buckets: emptyBuckets(), totals: emptyBucket() };
}

function emptyResult() {
  return {
    schemaVersion: 1,
    ok: false,
    blocker: null,
    branch: null,
    remote: null,
    defaultBranch: null,
    mergeBase: null,
    prUrl: null,
    prUrlSource: null,
    commits: [],
    diff: emptyDiff()
  };
}

const TEST_DIRS = new Set(["test", "tests", "__tests__", "spec", "specs", "e2e"]);
const DOC_DIRS = new Set(["docs", "doc", "scripts"]);
const DOC_EXTS = new Set([".md", ".mdx", ".rst", ".txt", ".adoc"]);
const CONFIG_DIRS = new Set(["config", "configs", ".config", ".github", ".gitlab", ".circleci", ".gitea", "ci"]);
const CONFIG_EXTS = new Set([".json", ".jsonc", ".yaml", ".yml", ".toml", ".ini", ".cfg", ".conf", ".lock", ".nix", ".properties"]);
const CONFIG_NAMES = new Set([
  "makefile", "dockerfile", "justfile", ".gitignore", ".gitattributes", ".editorconfig",
  ".npmrc", ".nvmrc", ".env", ".dockerignore", ".prettierrc", ".eslintrc", ".babelrc"
]);
const APP_DIRS = new Set(["src", "app", "apps", "lib", "libs", "packages", "cmd", "internal", "pkg"]);
const APP_EXTS = new Set([
  ".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".css", ".scss", ".html", ".vue", ".svelte",
  ".py", ".go", ".rs", ".c", ".h", ".cc", ".cpp", ".hpp", ".java", ".kt", ".swift", ".rb",
  ".php", ".sh", ".bash", ".zsh", ".fish", ".sql", ".graphql", ".proto"
]);
const TEST_FILE_RE = /(?:^|\.)(?:test|spec)\.[^/]+$|_(?:test|spec)\.[^/]+$|^test_[^/]+$/i;
const DOC_NAME_RE = /^(?:readme|license|licence|changelog|contributing|authors|notice|copying)(?:\.|$)/i;

function extname(name) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot).toLowerCase() : "";
}

function classifyPath(filePath) {
  const normalized = filePath.replaceAll("\\", "/").replace(/^\.\//, "");
  const segments = normalized.split("/").filter(Boolean);
  const base = (segments.at(-1) ?? normalized).toLowerCase();
  const top = (segments[0] ?? "").toLowerCase();
  const dirs = segments.slice(0, -1).map((part) => part.toLowerCase());
  const ext = extname(base);

  if (dirs.some((dir) => TEST_DIRS.has(dir)) || TEST_FILE_RE.test(base)) {
    return "tests";
  }
  if (DOC_DIRS.has(top) || DOC_EXTS.has(ext) || DOC_NAME_RE.test(base)) {
    return "docs";
  }
  if (CONFIG_DIRS.has(top)) {
    return "config";
  }
  if (segments.length === 1) {
    if (
      CONFIG_EXTS.has(ext) ||
      CONFIG_NAMES.has(base) ||
      base.startsWith(".env.") ||
      base.startsWith("dockerfile.") ||
      /(?:^|\.)config(?:\.[^/]+)?$/.test(base)
    ) {
      return "config";
    }
  }
  if (APP_DIRS.has(top) || APP_EXTS.has(ext)) {
    return "app";
  }
  return "other";
}

function parseNumstat(raw) {
  const tokens = raw.split("\0");
  const entries = [];
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index++];
    if (!token) {
      continue;
    }
    const firstTab = token.indexOf("\t");
    const secondTab = firstTab >= 0 ? token.indexOf("\t", firstTab + 1) : -1;
    if (firstTab < 0 || secondTab < 0) {
      continue;
    }
    const addRaw = token.slice(0, firstTab);
    const delRaw = token.slice(firstTab + 1, secondTab);
    let filePath = token.slice(secondTab + 1);
    if (filePath === "") {
      index += 1; // old path for a rename
      filePath = tokens[index++] ?? "";
    }
    if (!filePath) {
      continue;
    }
    const binary = addRaw === "-" || delRaw === "-";
    const additions = binary ? 0 : Number.parseInt(addRaw, 10) || 0;
    const deletions = binary ? 0 : Number.parseInt(delRaw, 10) || 0;
    entries.push({
      path: filePath,
      additions,
      deletions,
      binary,
      bucket: classifyPath(filePath)
    });
  }
  entries.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  return entries;
}

function buildDiff(entries) {
  const buckets = emptyBuckets();
  const totals = emptyBucket();
  for (const entry of entries) {
    const bucket = buckets[entry.bucket];
    const lines = entry.additions + entry.deletions;
    bucket.files += 1;
    bucket.additions += entry.additions;
    bucket.deletions += entry.deletions;
    bucket.lines += lines;
    totals.files += 1;
    totals.additions += entry.additions;
    totals.deletions += entry.deletions;
    totals.lines += lines;
  }
  return { entries, buckets, totals };
}

function parseCommits(raw) {
  const commits = [];
  for (const record of raw.split("\x1e")) {
    if (!record) {
      continue;
    }
    const fields = record.split("\x1f");
    if (fields.length < 4) {
      continue;
    }
    const [hash, subject, author, date] = fields;
    commits.push({
      hash,
      shortHash: hash.slice(0, 7),
      subject,
      author,
      date
    });
  }
  return commits;
}

function listRemotes(cwd) {
  const result = git(cwd, "remote");
  if (!result.ok) {
    return [];
  }
  return result.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function detectRemote(cwd, branch, remotes) {
  if (branch) {
    const upstream = git(cwd, "config", "--get", `branch.${branch}.remote`);
    if (upstream.ok) {
      const name = upstream.stdout.trim();
      if (name && name !== "." && remotes.includes(name)) {
        return { name, detectedFrom: "upstream" };
      }
    }
  }
  if (remotes.includes("origin")) {
    return { name: "origin", detectedFrom: "origin" };
  }
  if (remotes.length > 0) {
    return { name: remotes[0], detectedFrom: "first" };
  }
  return null;
}

function detectDefaultBranch(cwd, remoteName) {
  const symbolic = git(cwd, "symbolic-ref", "--quiet", `refs/remotes/${remoteName}/HEAD`);
  if (symbolic.ok) {
    const ref = symbolic.stdout.trim();
    const prefix = `refs/remotes/${remoteName}/`;
    if (ref.startsWith(prefix) && ref.length > prefix.length) {
      const name = ref.slice(prefix.length);
      return { name, ref: `${remoteName}/${name}`, detectedFrom: "symbolic-ref" };
    }
  }

  const lsRemote = git(cwd, "ls-remote", "--symref", remoteName, "HEAD");
  if (lsRemote.ok) {
    for (const line of lsRemote.stdout.split(/\r?\n/)) {
      const match = /^ref:\s+refs\/heads\/(\S+)\s+HEAD(?:\s|$)/.exec(line.trim());
      if (match) {
        const name = match[1];
        return { name, ref: `${remoteName}/${name}`, detectedFrom: "ls-remote-symref" };
      }
    }
  }

  const gh = run("gh", ["repo", "view", "--json", "defaultBranchRef", "--jq", ".defaultBranchRef.name"], cwd);
  if (gh.ok) {
    const name = gh.stdout.trim();
    if (name && name !== "null") {
      return { name, ref: `${remoteName}/${name}`, detectedFrom: "gh" };
    }
  }

  const glabName = detectGlabDefaultBranch(cwd);
  if (glabName) {
    return { name: glabName, ref: `${remoteName}/${glabName}`, detectedFrom: "glab" };
  }
  return null;
}

function parseJson(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function detectGlabDefaultBranch(cwd) {
  for (const args of [["repo", "view", "--output", "json"], ["repo", "view", "-F", "json"]]) {
    const result = run("glab", args, cwd);
    if (!result.ok) {
      continue;
    }
    const data = parseJson(result.stdout);
    if (data) {
      const name = data.default_branch ?? data.defaultBranch ?? data.defaultBranchRef?.name;
      if (typeof name === "string" && name) {
        return name;
      }
    }
    const plain = /(?:default[_ ]?branch|Default branch)\s*[:=]\s*(\S+)/i.exec(result.stdout);
    if (plain) {
      return plain[1].replace(/^["']|["']$/g, "");
    }
  }
  return null;
}

function hostFromRemoteUrl(url) {
  if (!url) {
    return "";
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch {
      return "";
    }
  }
  const scp = /^(?:[^@/]+@)?([^:/]+):/.exec(url);
  return scp ? scp[1].toLowerCase() : "";
}

function findPrUrl(cwd, remoteUrl) {
  const host = hostFromRemoteUrl(remoteUrl);
  const order = host.includes("gitlab") ? ["glab", "gh"] : ["gh", "glab"];
  for (const tool of order) {
    const url = tool === "gh" ? ghPrUrl(cwd) : glabMrUrl(cwd);
    if (url) {
      return { url, source: tool };
    }
  }
  return { url: null, source: null };
}

function ghPrUrl(cwd) {
  const result = run("gh", ["pr", "view", "--json", "url", "--jq", ".url"], cwd);
  if (!result.ok) {
    return null;
  }
  const value = result.stdout.trim();
  if (!value || value === "null") {
    return null;
  }
  if (value.startsWith("{")) {
    const data = parseJson(value);
    return typeof data?.url === "string" && data.url ? data.url : null;
  }
  return value;
}

function glabMrUrl(cwd) {
  for (const args of [["mr", "view", "--output", "json"], ["mr", "view", "-F", "json"]]) {
    const result = run("glab", args, cwd);
    if (!result.ok) {
      continue;
    }
    const data = parseJson(result.stdout);
    if (data) {
      const value = data.web_url ?? data.webUrl ?? data.url;
      if (typeof value === "string" && value) {
        return value;
      }
    }
    const plain = /https?:\/\/\S+/.exec(result.stdout);
    if (plain) {
      return plain[0];
    }
  }
  return null;
}

function omitBlocked(payload, code, message) {
  payload.ok = false;
  payload.blocker = { code, message };
  payload.prUrl = null;
  payload.prUrlSource = null;
  payload.commits = [];
  payload.diff = emptyDiff();
  process.stderr.write(`${message}\n`);
  process.stdout.write(`${JSON.stringify(payload)}\n`);
  process.exitCode = 1;
}

function main() {
  const cwd = process.cwd();
  const payload = emptyResult();

  const inside = git(cwd, "rev-parse", "--is-inside-work-tree");
  if (!inside.ok || inside.stdout.trim() !== "true") {
    return omitBlocked(payload, "not-a-git-repo", "Blocker: not inside a git work tree.");
  }

  const branchResult = git(cwd, "symbolic-ref", "--quiet", "--short", "HEAD");
  const branch = branchResult.ok && branchResult.stdout.trim() ? branchResult.stdout.trim() : null;
  payload.branch = branch;

  const remotes = listRemotes(cwd);
  const remote = detectRemote(cwd, branch, remotes);
  if (!remote) {
    return omitBlocked(payload, "remote-not-found", "Blocker: cannot discover this repo's remote.");
  }
  const urlResult = git(cwd, "remote", "get-url", remote.name);
  const remoteUrl = urlResult.ok && urlResult.stdout.trim() ? urlResult.stdout.trim().split(/\r?\n/)[0] : null;
  payload.remote = { name: remote.name, url: remoteUrl, detectedFrom: remote.detectedFrom };

  const defaultBranch = detectDefaultBranch(cwd, remote.name);
  if (!defaultBranch) {
    return omitBlocked(
      payload,
      "default-branch-not-found",
      `Blocker: cannot discover the default branch for ${remote.name}.`
    );
  }
  payload.defaultBranch = defaultBranch;

  const mergeBaseResult = git(cwd, "merge-base", defaultBranch.ref, "HEAD");
  const mergeBase = mergeBaseResult.ok ? mergeBaseResult.stdout.trim() : "";
  if (!mergeBase) {
    return omitBlocked(
      payload,
      "merge-base-not-found",
      `Blocker: cannot find the merge base between ${defaultBranch.ref} and HEAD.`
    );
  }
  payload.mergeBase = mergeBase;

  const headResult = git(cwd, "rev-parse", "HEAD");
  if (!headResult.ok || !headResult.stdout.trim()) {
    return omitBlocked(payload, "git-command-failed", "Blocker: cannot resolve HEAD.");
  }
  const head = headResult.stdout.trim();

  const logResult = git(cwd, "log", "--no-color", "--no-show-signature", "--format=%H%x1f%s%x1f%an%x1f%aI%x1e", `${mergeBase}..${head}`);
  if (!logResult.ok) {
    return omitBlocked(payload, "git-command-failed", "Blocker: git log failed.");
  }
  payload.commits = parseCommits(logResult.stdout);

  const diffResult = git(cwd, "diff", "--numstat", "-z", "-M", mergeBase, head);
  if (!diffResult.ok) {
    return omitBlocked(payload, "git-command-failed", "Blocker: git diff failed.");
  }
  payload.diff = buildDiff(parseNumstat(diffResult.stdout));

  const pr = findPrUrl(cwd, remoteUrl);
  payload.prUrl = pr.url;
  payload.prUrlSource = pr.source;
  payload.ok = true;

  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

try {
  main();
} catch {
  const payload = emptyResult();
  const message = "Blocker: pr-brief failed to inspect this repository.";
  payload.blocker = { code: "git-command-failed", message };
  process.stderr.write(`${message}\n`);
  process.stdout.write(`${JSON.stringify(payload)}\n`);
  process.exitCode = 1;
}
