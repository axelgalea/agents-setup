import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "pr-brief.mjs")

const GIT_BIN = (() => {
  const result = spawnSync("which", ["git"], { encoding: "utf8" })
  if (result.status !== 0 || !result.stdout.trim()) {
    throw new Error("git is required for pr-brief tests")
  }
  return result.stdout.trim()
})()

const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  GIT_AUTHOR_NAME: "Test Writer",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test Writer",
  GIT_COMMITTER_EMAIL: "test@example.com",
  GIT_PAGER: "cat"
}

function git(cwd, args, { allowFailure = false } = {}) {
  const result = spawnSync(GIT_BIN, args, { cwd, env: GIT_ENV, encoding: "utf8" })
  if (!allowFailure && result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr || result.stdout}`)
  }
  return (result.stdout ?? "").trim()
}

function withTemp(fn) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "pr-brief-test-")))
  try {
    return fn(root)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

function writeFiles(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel)
    if (content === null) {
      fs.rmSync(full, { force: true })
      continue
    }
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, content)
  }
}

function commitAll(cwd, message) {
  git(cwd, ["add", "-A"])
  git(cwd, ["commit", "-q", "-m", message])
}

function setupRepo(root, { initial = {}, changes = [], withSymbolicHead = true } = {}) {
  const work = path.join(root, "work")
  const bare = path.join(root, "remote.git")

  git(root, ["init", "-q", "-b", "main", work])
  writeFiles(work, initial)
  commitAll(work, "initial")
  const initialSha = git(work, ["rev-parse", "HEAD"])

  git(root, ["init", "--bare", "-q", "-b", "main", bare])
  git(work, ["remote", "add", "origin", bare])
  git(work, ["push", "-q", "-u", "origin", "main"])
  if (withSymbolicHead) {
    git(work, ["remote", "set-head", "origin", "main"])
  }

  git(work, ["checkout", "-q", "-b", "feature"])
  for (const change of changes) {
    writeFiles(work, change.files)
    commitAll(work, change.message)
  }
  return { work, bare, initialSha, headSha: git(work, ["rev-parse", "HEAD"]) }
}

function executable(dir, name, body) {
  const file = path.join(dir, name)
  fs.writeFileSync(file, body)
  fs.chmodSync(file, 0o755)
  return file
}

function runCli(cwd, { gh, glab } = {}) {
  const binDir = fs.mkdtempSync(path.join(os.tmpdir(), "pr-brief-bin-"))
  try {
    fs.symlinkSync(GIT_BIN, path.join(binDir, "git"))
    if (gh) {
      executable(binDir, "gh", gh)
    }
    if (glab) {
      executable(binDir, "glab", glab)
    }
    const result = spawnSync(process.execPath, [SCRIPT], {
      cwd,
      env: { ...GIT_ENV, PATH: binDir },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    })
    return {
      status: result.status ?? 1,
      stdout: result.stdout ?? "",
      stderr: result.stderr ?? ""
    }
  } finally {
    fs.rmSync(binDir, { recursive: true, force: true })
  }
}

function parseJsonOnly(result) {
  assert.ok(result.stdout.endsWith("\n"), "stdout must end with one newline")
  const body = result.stdout.slice(0, -1)
  assert.equal(body.includes("\n"), false, "stdout must contain only one JSON line")
  assert.equal(body.startsWith("{"), true, "stdout must start with a JSON object")
  return JSON.parse(body)
}

const GH_SCRIPT = `#!/bin/sh
if [ "$1 $2 $3" = "repo view --json" ]; then
  echo "trunk"
  exit 0
fi
if [ "$1 $2 $3" = "pr view --json" ]; then
  echo "https://github.com/acme/repo/pull/42"
  exit 0
fi
exit 1
`

const GLAB_SCRIPT = `#!/bin/sh
if [ "$1 $2 $3" = "repo view --output" ]; then
  echo '{"default_branch":"trunk"}'
  exit 0
fi
if [ "$1 $2 $3" = "mr view --output" ]; then
  echo '{"web_url":"https://gitlab.example/group/proj/-/merge_requests/7"}'
  exit 0
fi
exit 1
`

test("normal detection reports branch, remote, default branch, merge base, commits, and PR URL", () => {
  withTemp((root) => {
    const repo = setupRepo(root, {
      initial: {
        "src/app.js": "one\ntwo\n",
        "docs/guide.md": "guide\n",
        "package.json": "{}\n"
      },
      changes: [
        {
          message: "add feature",
          files: {
            "src/app.js": "one\nTWO\nthree\n",
            "tests/app.test.js": "test\n",
            "docs/guide.md": "guide\nmore\n",
            "scripts/build.mjs": "build\n",
            "assets/other.bin": "asset\n",
            "assets/logo.bin": Buffer.from([0, 1, 2, 0, 255]),
            "src/feature.test.ts": "spec\n"
          }
        },
        {
          message: "update package",
          files: { "package.json": '{"name":"x"}\n' }
        }
      ]
    })
    git(repo.work, ["remote", "add", "aaa", repo.bare])
    git(repo.work, ["config", "branch.feature.remote", "origin"])

    const result = runCli(repo.work)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stderr, "")
    const payload = parseJsonOnly(result)

    assert.equal(payload.schemaVersion, 1)
    assert.equal(payload.ok, true)
    assert.equal(payload.blocker, null)
    assert.equal(payload.branch, "feature")
    assert.deepEqual(payload.remote, { name: "origin", url: repo.bare, detectedFrom: "upstream" })
    assert.deepEqual(payload.defaultBranch, {
      name: "main",
      ref: "origin/main",
      detectedFrom: "symbolic-ref"
    })
    assert.equal(payload.mergeBase, repo.initialSha)
    assert.equal(payload.prUrl, null)
    assert.equal(payload.prUrlSource, null)

    assert.deepEqual(
      payload.commits.map((commit) => commit.subject),
      ["update package", "add feature"]
    )
    assert.equal(payload.commits[0].hash, repo.headSha)
    assert.equal(payload.commits[0].shortHash, repo.headSha.slice(0, 7))
    assert.equal(payload.commits[0].author, "Test Writer")
    assert.match(payload.commits[0].date, /^\d{4}-\d{2}-\d{2}T/)

    assert.deepEqual(
      payload.diff.entries.map((entry) => [entry.path, entry.bucket, entry.binary]),
      [
        ["assets/logo.bin", "other", true],
        ["assets/other.bin", "other", false],
        ["docs/guide.md", "docs", false],
        ["package.json", "config", false],
        ["scripts/build.mjs", "docs", false],
        ["src/app.js", "app", false],
        ["src/feature.test.ts", "tests", false],
        ["tests/app.test.js", "tests", false]
      ]
    )
    assert.deepEqual(payload.diff.buckets, {
      app: { files: 1, additions: 2, deletions: 1, lines: 3 },
      tests: { files: 2, additions: 2, deletions: 0, lines: 2 },
      docs: { files: 2, additions: 2, deletions: 0, lines: 2 },
      config: { files: 1, additions: 1, deletions: 1, lines: 2 },
      other: { files: 2, additions: 1, deletions: 0, lines: 1 }
    })
    assert.deepEqual(payload.diff.totals, { files: 8, additions: 8, deletions: 2, lines: 10 })
  })
})

test("discovers the default branch through ls-remote --symref when the local remote HEAD ref is absent", () => {
  withTemp((root) => {
    const repo = setupRepo(root, {
      initial: { "src/app.js": "a\n" },
      changes: [{ message: "change", files: { "src/app.js": "a\nb\n" } }],
      withSymbolicHead: false
    })
    assert.equal(
      git(repo.work, ["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"], { allowFailure: true }),
      ""
    )

    const result = runCli(repo.work)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stderr, "")
    const payload = parseJsonOnly(result)
    assert.equal(payload.ok, true)
    assert.equal(payload.remote.name, "origin")
    assert.equal(payload.remote.detectedFrom, "origin")
    assert.deepEqual(payload.defaultBranch, {
      name: "main",
      ref: "origin/main",
      detectedFrom: "ls-remote-symref"
    })
    assert.equal(payload.mergeBase, repo.initialSha)
  })
})

test("prefers the branch upstream remote, then origin, then the first configured remote", () => {
  withTemp((root) => {
    const repo = setupRepo(root, {
      initial: { "src/app.js": "a\n" },
      changes: [{ message: "change", files: { "src/app.js": "a\nb\n" } }]
    })
    const upstream = path.join(root, "upstream.git")
    git(root, ["init", "--bare", "-q", "-b", "main", upstream])
    git(repo.work, ["remote", "add", "upstream", upstream])
    git(repo.work, ["push", "-q", "upstream", "main"])
    git(repo.work, ["fetch", "-q", "upstream"])
    git(repo.work, ["remote", "set-head", "upstream", "main"])
    git(repo.work, ["branch", "--set-upstream-to=upstream/main", "feature"])

    const upstreamResult = runCli(repo.work)
    assert.equal(upstreamResult.status, 0, upstreamResult.stderr)
    const upstreamPayload = parseJsonOnly(upstreamResult)
    assert.equal(upstreamPayload.remote.name, "upstream")
    assert.equal(upstreamPayload.remote.detectedFrom, "upstream")
    assert.equal(upstreamPayload.defaultBranch.ref, "upstream/main")
    assert.equal(upstreamPayload.mergeBase, repo.initialSha)

    git(repo.work, ["branch", "--unset-upstream"])
    const originResult = runCli(repo.work)
    assert.equal(originResult.status, 0, originResult.stderr)
    const originPayload = parseJsonOnly(originResult)
    assert.equal(originPayload.remote.name, "origin")
    assert.equal(originPayload.remote.detectedFrom, "origin")

    git(repo.work, ["remote", "remove", "origin"])
    const firstResult = runCli(repo.work)
    assert.equal(firstResult.status, 0, firstResult.stderr)
    const firstPayload = parseJsonOnly(firstResult)
    assert.equal(firstPayload.remote.name, "upstream")
    assert.equal(firstPayload.remote.detectedFrom, "first")
  })
})

test("uses gh for the PR URL and glab for the MR URL when available", () => {
  withTemp((root) => {
    const repo = setupRepo(root, {
      initial: { "src/app.js": "a\n" },
      changes: [{ message: "change", files: { "src/app.js": "a\nb\n" } }]
    })

    const ghResult = runCli(repo.work, { gh: GH_SCRIPT })
    assert.equal(ghResult.status, 0, ghResult.stderr)
    assert.equal(ghResult.stderr, "")
    const ghPayload = parseJsonOnly(ghResult)
    assert.equal(ghPayload.prUrl, "https://github.com/acme/repo/pull/42")
    assert.equal(ghPayload.prUrlSource, "gh")

    const glabResult = runCli(repo.work, { glab: GLAB_SCRIPT })
    assert.equal(glabResult.status, 0, glabResult.stderr)
    assert.equal(glabResult.stderr, "")
    const glabPayload = parseJsonOnly(glabResult)
    assert.equal(glabPayload.prUrl, "https://gitlab.example/group/proj/-/merge_requests/7")
    assert.equal(glabPayload.prUrlSource, "glab")
  })
})

test("falls back to gh or glab for the default branch when git cannot discover it", () => {
  for (const [tool, script, expectedUrl] of [
    ["gh", GH_SCRIPT, "https://github.com/acme/repo/pull/42"],
    ["glab", GLAB_SCRIPT, "https://gitlab.example/group/proj/-/merge_requests/7"]
  ]) {
    withTemp((root) => {
      const repo = setupRepo(root, {
        initial: { "src/app.js": "a\n" },
        changes: [{ message: "change", files: { "src/app.js": "a\nb\n" } }]
      })
      const notARepo = path.join(root, "not-a-remote")
      fs.mkdirSync(notARepo)
      git(repo.work, ["remote", "set-url", "origin", notARepo])
      git(repo.work, ["symbolic-ref", "-d", "refs/remotes/origin/HEAD"], { allowFailure: true })
      git(repo.work, ["update-ref", "refs/remotes/origin/trunk", repo.initialSha])

      const result = runCli(repo.work, { [tool]: script })
      assert.equal(result.status, 0, result.stderr)
      assert.equal(result.stderr, "")
      const payload = parseJsonOnly(result)
      assert.equal(payload.ok, true)
      assert.deepEqual(payload.defaultBranch, {
        name: "trunk",
        ref: "origin/trunk",
        detectedFrom: tool
      })
      assert.equal(payload.prUrl, expectedUrl)
      assert.equal(payload.prUrlSource, tool)
    })
  }
})

test("returns a clear blocker when the remote cannot be discovered", () => {
  withTemp((root) => {
    const work = path.join(root, "work")
    git(root, ["init", "-q", "-b", "main", work])
    writeFiles(work, { "src/app.js": "a\n" })
    commitAll(work, "initial")

    const result = runCli(work)
    assert.equal(result.status, 1)
    assert.equal(result.stderr, "Blocker: cannot discover this repo's remote.\n")
    const payload = parseJsonOnly(result)
    assert.equal(payload.ok, false)
    assert.deepEqual(payload.blocker, {
      code: "remote-not-found",
      message: "Blocker: cannot discover this repo's remote."
    })
    assert.equal(payload.branch, "main")
    assert.equal(payload.remote, null)
    assert.equal(payload.defaultBranch, null)
    assert.equal(payload.mergeBase, null)
    assert.deepEqual(payload.commits, [])
    assert.deepEqual(payload.diff.entries, [])
  })
})

test("returns a clear blocker when the default branch cannot be discovered", () => {
  withTemp((root) => {
    const work = path.join(root, "work")
    const notARepo = path.join(root, "not-a-remote")
    git(root, ["init", "-q", "-b", "main", work])
    fs.mkdirSync(notARepo)
    writeFiles(work, { "src/app.js": "a\n" })
    commitAll(work, "initial")
    git(work, ["remote", "add", "origin", notARepo])

    const result = runCli(work)
    assert.equal(result.status, 1)
    assert.equal(result.stderr, "Blocker: cannot discover the default branch for origin.\n")
    const payload = parseJsonOnly(result)
    assert.equal(payload.ok, false)
    assert.deepEqual(payload.blocker, {
      code: "default-branch-not-found",
      message: "Blocker: cannot discover the default branch for origin."
    })
    assert.equal(payload.remote.name, "origin")
    assert.equal(payload.remote.url, notARepo)
    assert.equal(payload.defaultBranch, null)
    assert.equal(payload.mergeBase, null)
  })
})

test("returns a clear blocker when the merge base cannot be discovered", () => {
  withTemp((root) => {
    const seed = path.join(root, "seed")
    const bare = path.join(root, "remote.git")
    const work = path.join(root, "work")

    git(root, ["init", "-q", "-b", "main", seed])
    writeFiles(seed, { "src/app.js": "seed\n" })
    commitAll(seed, "seed")
    git(root, ["init", "--bare", "-q", "-b", "main", bare])
    git(seed, ["remote", "add", "origin", bare])
    git(seed, ["push", "-q", "-u", "origin", "main"])

    git(root, ["init", "-q", "-b", "main", work])
    writeFiles(work, { "src/app.js": "local\n" })
    commitAll(work, "local")
    git(work, ["remote", "add", "origin", bare])

    const result = runCli(work)
    assert.equal(result.status, 1)
    assert.equal(
      result.stderr,
      "Blocker: cannot find the merge base between origin/main and HEAD.\n"
    )
    const payload = parseJsonOnly(result)
    assert.equal(payload.ok, false)
    assert.deepEqual(payload.blocker, {
      code: "merge-base-not-found",
      message: "Blocker: cannot find the merge base between origin/main and HEAD."
    })
    assert.equal(payload.remote.name, "origin")
    assert.deepEqual(payload.defaultBranch, {
      name: "main",
      ref: "origin/main",
      detectedFrom: "ls-remote-symref"
    })
    assert.equal(payload.mergeBase, null)
  })
})

test("writes only one JSON object to stdout on fatal errors", () => {
  withTemp((root) => {
    const result = runCli(root)
    assert.equal(result.status, 1)
    assert.equal(result.stderr, "Blocker: not inside a git work tree.\n")
    const payload = parseJsonOnly(result)
    assert.equal(payload.ok, false)
    assert.equal(payload.blocker.code, "not-a-git-repo")
    assert.equal(payload.blocker.message, "Blocker: not inside a git work tree.")
  })
})
