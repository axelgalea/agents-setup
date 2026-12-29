<img src="assets/icon.svg" width="64" height="64" alt="">

# skills

Agent skills, installable with [`npx skills`](https://github.com/vercel-labs/skills).

## Install

```bash
# pick from the skills in this repo
npx skills add axelgalea/skills

# or install one directly
npx skills add axelgalea/skills --skill effect
```

Or clone this repo and run the install script:

```bash
git clone https://github.com/axelgalea/agents-setup
cd agents-setup
./install.sh
```

`install.sh` links every skill in `skills/` into `~/.agents/skills`, then links every skill in `~/.agents/skills` into `~/.claude/skills`, `~/.codex/skills`, `~/.gemini/config/skills`, and `~/.gemini/antigravity/global_skills`. It also links the shared `scripts/` directory to `~/.agents/scripts` so installed skills can invoke the same deterministic helpers. Run it again after `git pull`.

`npx skills add` copies skill folders only. Skills that call shared deterministic helpers require the repository `scripts/` directory to be linked at `~/.agents/scripts`; use `install.sh` for the full setup.

## Skills

| Skill | Description |
| --- | --- |
| [`effect`](skills/effect/SKILL.md) | Coding conventions and API patterns for Effect v4, including services, schemas, SQL models, layers, RPC, tests, HTTP, and React state with Effect Atom, plus the code rules for all TypeScript in a project. Adapted from Kit Langton's work, see [NOTICE](skills/effect/NOTICE.md). |
| [`effect-project`](skills/effect-project/SKILL.md) | Project structure, package boundaries, feature folders, application wiring, and development workflow for CLI, server-only, and full-stack Effect projects. Invoke explicitly with `$effect-project`. Use with `effect`. |
| [`effect-authorization`](skills/effect-authorization/SKILL.md) | Role-based authorization for Effect v4. Roles, resources and CRUD operations are Schema literals, the database stores role grants and role assignments, and every other rule is a composable policy function next to its resource. Use with `effect`. |
| [`env-schema`](skills/env-schema/SKILL.md) | Documents environment variables in a committed `.env.schema` read by Varlock, so agents work with names and descriptions and never read real values. Replaces `.env.example` in any language. |
| [`effect-review`](skills/effect-review/SKILL.md) | Reviews changed TypeScript with a read-only subagent against the code rules and the Effect references that match the change, then verifies and fixes the findings in up to two rounds. Use with `effect`. |
| [`sol-loop`](skills/sol-loop/SKILL.md) | Reviews code changes with Sol in bounded rounds. Copied from [t3dotgg/tstack](https://github.com/t3dotgg/tstack/tree/1085050f3baed1ac724caa4a8166145fb2ac88af/skills/sol-loop) under the [MIT license](skills/sol-loop/LICENSE). |
| [`documentation-work`](skills/documentation-work/SKILL.md) | Writes, updates, closes, and audits code-verified change briefs, feature specs, module records, architecture overviews, ADRs, and runbooks, with a read-only Python validator. |
| [`create-plan`](skills/create-plan/SKILL.md) | Splits a change into dependent tasks with exact file lists, acceptance criteria, checks and a worker card for each task. |
| [`execute-plan`](skills/execute-plan/SKILL.md) | Validates an approved plan, runs independent tasks in parallel in one checkout, verifies edits and checks, and optionally commits each task. |
| [`unslop`](skills/unslop/SKILL.md) | Removes AI writing patterns when writing, editing, reviewing, or summarizing prose. Adapted from [pstack](https://github.com/cursor/plugins/tree/b1695c2019b650ca5d4a66a6a6d805233c806d6d/pstack/skills/unslop) for automatic use, see the [MIT license](skills/unslop/LICENSE). |
| [`api-design`](skills/api-design/SKILL.md) | Designs or audits an API, module boundary, or codebase structure with six lenses and real call sites. Copied from [Kit Langton's skills](https://skills.kitlangton.com/). |
| [`simplify`](skills/simplify/SKILL.md) | Simplifies code by deleting concepts, state, indirection, and work while it keeps features and public contracts. Copied from [Kit Langton's skills](https://skills.kitlangton.com/). |
| [`decisions`](skills/decisions/SKILL.md) | Walks the user through open decisions, one per message, in plain Markdown. Copied from [Kit Langton's skills](https://skills.kitlangton.com/). |
| [`catch-up`](skills/catch-up/SKILL.md) | Writes a short status summary grouped by theme, with tables or Mermaid diagrams where they read better than prose. Copied from [Kit Langton's skills](https://skills.kitlangton.com/). |
| [`pr-brief`](skills/pr-brief/SKILL.md) | Summarizes one PR or branch on one screen with a verdict, a size bar, a Mermaid change map, confidence, and risk. Copied from [Kit Langton's skills](https://skills.kitlangton.com/). |
| [`state-of-the-art`](skills/state-of-the-art/SKILL.md) | Sends N parallel web searchers across papers, code, blogs and forums, has one strong model turn the findings into ranked ideas, and tests the best ones with prototypes. A read-only Node script checks the reports and citations. |
| [`ui-craft`](skills/ui-craft/SKILL.md) | Designs, builds, and polishes production Effect UI components, views, wrappers, and standalone HTML CDN prototypes with Tailwind v4, `effectcn`, and deterministic tests. |
| [`design-system-spec`](skills/design-system-spec/SKILL.md) | Turns screenshots, websites, design files and existing interfaces into a reusable `DESIGN.md`. Defines how new screens should look and checks them against the reference. |
| [`skill-forge`](skills/skill-forge/SKILL.md) | Designs, audits, verifies, and refactors a harness-agnostic skill from scratch or from an existing skill. |

Install both skills to use the project conventions. `effect-project` reads the
coding and API references in `effect`. Install `effect` alone if you only want
the coding guidance.

Created in [T3 Code](https://t3.codes).
