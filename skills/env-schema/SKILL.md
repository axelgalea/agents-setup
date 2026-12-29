---
name: env-schema
description: Document environment variables in a committed `.env.schema` with Varlock, so agents never read real values. Use when adding, renaming or removing an env var, setting up config in a new project, or replacing `.env.example`. Do not use for reading config inside Effect code or for managing production secrets.
---

# Env schema

`.env.schema` is committed and lists every variable without real values. `.env` holds the values, stays in `.gitignore`, and belongs to the user.

## Rules

- Read and edit only `.env.schema`. Never read, search, copy or write any other `.env*` file.
- Never run a command that prints real values: `varlock printenv`, `varlock reveal`, `varlock load` with `--format`, `env`, or `printenv`. To check the configuration, run `varlock load --agent`, which masks sensitive values.
- When the code starts or stops reading a variable, change `.env.schema` in the same change. Tell the user the name of each variable they must set in `.env`.
- Do not create `.env.example`. If one exists, move its names and descriptions to `.env.schema` and ask before you delete it.
- The schema does not stop a process that runs as the user from reading `.env`. Say so if the user asks for isolation.

## Format

```bash
# Variables for apps/server. Committed, without real values.
# @defaultSensitive=true @defaultRequired=false
# ---

# PostgreSQL connection. Required
# @type=string
DATABASE_URL=

# @type=enum(dev, qa, prod) @sensitive=false
STAGE=

# @type=port @sensitive=false
PORT=3000
```

- Variables are sensitive by default. Add `@sensitive=false` only to values that can appear in logs and in an agent's context.
- Add `@type=string` to every sensitive variable. Without it, Varlock reads an all-digit secret as a number and does not mask it.
- Write a default only when the code already uses the same default and it is not a secret. Leave variables such as `STAGE` empty, because Varlock would inject the default in production.
- Say "Required" in the comment. Use `@required` only when every script in the package needs the variable. It also stops type checks and tests that run without `.env`.
- List every variable the user may have in `.env`. An empty variable that is missing from the schema stops the app.
- Quote values that contain `$`, `#` or parentheses. Varlock reads `$NAME` as a reference and `name(...)` as a function.
- A sensitive value is masked wherever it appears in logs. If `EMAIL_HOST` can be `localhost`, use `@type=string @sensitive={redact=false}`.

## Set up

| Project | Steps |
| --- | --- |
| Node with nub | Run `nub add varlock`, with `-W` in a workspace. Nub finds `.env.schema` and runs Varlock for each script. Use a regular dependency, because `nub <file>` fails in production without it. |
| Node without nub | Install `varlock` and put `varlock run --` before the command in each script. |
| Python, Go, Rust, PHP, Java, C# and others | Install the [standalone binary](https://varlock.dev/getting-started/installation/) and run `varlock run -- <command>`. Remove the library that loads `.env`. |

1. Create one `.env.schema` in each package that reads variables. Get the names from the code and the docs.
2. Add `.env*` and `!.env.schema` to `.gitignore`.
3. Create `.varlock/config.json` at the root with `{ "telemetryDisabled": true }`.
4. Let agents read `.env.schema` and deny the other `.env*` files in the project's permission settings. A deny rule for `.env*` also blocks the schema.
5. Keep `.env.schema` out of Docker images that receive their variables from the platform.

## Check

1. Run `varlock load --agent` in each package.
2. Run the package's type check and tests.
