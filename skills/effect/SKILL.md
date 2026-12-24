---
name: effect
description: Rules and patterns for TypeScript applications built on the latest Effect v4 release. Use when writing, editing, or reviewing code that imports `effect` or `@effect/*`, including services, layers, schemas, SQL models with `Model` and `SqlModel`, typed errors, config, tests with `@effect/vitest`, HTTP clients, RPC contracts and middleware, retry and polling, streams, caching, compiler setup, and React state with Effect Atom (`effect/reactivity`, `@effect/atom-react`). Also holds the project's code rules for all TypeScript and the steps to save a correction.
---

# Effect

Always use the latest stable release of Effect. Run `npm view effect version` to
find it. Do not take the version from memory or from an example. Pin `effect`
and its runtime and test `@effect/*` packages to that exact release, and upgrade
them together. Compiler tooling such as `@effect/tsgo` has its own version.

If a project is on an older release, tell the user and propose the upgrade. Do
not upgrade it as a side effect of another task.

These references were last checked against `effect@4.2.1`. If the latest release
is newer, read the entries above 4.2.1 in the [changelog](https://github.com/Effect-TS/effect/blob/main/packages/effect/CHANGELOG.md)
before you rely on an example. Effect marks `effect/ui` as experimental, so a
patch release can break it. The installed version decides which APIs exist, so
check `repos/effect` at that version when an API is not covered here.

The user can explicitly invoke `effect-project` for project layout, package
ownership, and development workflow. Do not invoke it automatically. This skill
owns coding conventions and API guidance and works without the project skill.

## Read the reference for the task

Read only the files that match the task. If a task spans several, read all of them before editing.

| Task | File |
| --- | --- |
| Service modules, layers, runtime wiring, `Effect.fn`, background work | [references/services-layers.md](references/services-layers.md) |
| Records, brands, variants, optional keys, decoding, typed errors | [references/schema-errors.md](references/schema-errors.md) |
| SQL table rows with `Model.Class`, repositories, `SqlModel`, `SqlSchema` | [references/sql-models.md](references/sql-models.md) |
| Env vars, `Config`, `ConfigProvider`, config-backed layers | [references/config.md](references/config.md) |
| `@effect/vitest`, virtual time, fakes, test layers | [references/testing.md](references/testing.md) |
| Dependencies, `tsconfig`, package compilation, Effect language service | [references/project-setup.md](references/project-setup.md) |
| Outgoing HTTP calls and API adapters | [references/http-clients.md](references/http-clients.md) |
| RPC contracts, middleware, handlers, serializers, transports | [references/rpc.md](references/rpc.md) |
| RPC queries and mutations with `AtomRpc` | [references/rpc-atoms.md](references/rpc-atoms.md) |
| RPC handlers, HTTP transport, or AtomRpc tests | [references/rpc-testing.md](references/rpc-testing.md) |
| Retry, repeat, polling, backoff, timeouts | [references/scheduling.md](references/scheduling.md) |
| Streams, queues, pubsub, pagination, event consumers | [references/streams.md](references/streams.md) |
| Memoization, TTL caches, request dedupe, batching | [references/caching.md](references/caching.md) |
| React components with atoms, `AsyncResult`, hooks | [references/atom-react.md](references/atom-react.md) |

## Defaults for every task

- Each service lives in its own module that exports `Interface`, `Service`, `layer`, and its errors, and ends with `export * as UserRepo from "./user-repo.js"`. Consumers write `UserRepo.Service`.
- Wrap every public service method in `Effect.fn("UserRepo.get")`. An operation with no arguments is a plain Effect value named with `Effect.withSpan`, not a `() => Effect` function.
- Fail with a tagged error by writing `return yield* new NotFound({ id })`.
- Compose workflows with `Effect.gen(function* () { ... })`.
- Define each SQL table row with `Model.Class` from `effect/schema`, and read and write it with `SqlModel` and `SqlSchema`.
- Model other records with `Schema.Struct` plus a same-name `interface`. Do not use `Schema.Class`.
- Decode unknown input with `Schema.decodeUnknownEffect`.
- Read runtime config through `Config` in a layer, never `process.env` in application code.
- Use `Schedule` for retry and repeat, `Stream` for many values over time, and `Cache` for keyed memoization. Do not hand-roll loops, sleeps, or `Map` caches.

## Names that changed

Model training data and most online examples use v3 or v4 prerelease names.

| Old | Current |
| --- | --- |
| `effect/unstable/http`, `effect/unstable/reactivity`, `effect/unstable/cli` | `effect/http`, `effect/reactivity`, `effect/cli` |
| `import { TestClock } from "effect"` | `import { TestClock } from "effect/testing"` |
| `Context.Tag`, `Effect.Service`, `.Default` | `Context.Service` plus an explicit `layer` |
| `Schema.TaggedErrorClass` | `Schema.TaggedError` |
| `Config.string`, `Config.redacted`, `Config.mapOrFail` | `Config.String`, `Config.Redacted`, `Config.mapEffect` |
| `Effect.catchAll` | `Effect.catch`, or `Effect.catchTag` for one tag |
| `Effect.fork`, `Effect.forkDaemon` | `Effect.forkChild`, `Effect.forkDetach`, or `Effect.forkScoped` in a layer |
| `Either` | `Result` |
| `Atom` result type `Result` | `AsyncResult` |

## Boundary rules

- Keep HTTP handlers thin: decode input, call services, map typed errors to responses. Business rules live in services.
- Wrap SDKs, CLIs, and external APIs in a service at the adapter boundary.
- Keep network calls outside database transactions.
- Catch or retry only where the boundary has a truthful response. Retry only idempotent operations.
- Let exhausted failures stay visible unless the boundary has a real fallback.
- Do not use `Context.Reference` defaults to hide credentials, persistence, transports, or external services.

## Code rules

These rules apply to all TypeScript in the project, with or without Effect.

### Data and variants

- Model mutually exclusive phases of one workflow as one tagged union, with each phase's data on its own variant. Keep independent facts as separate fields. A truly binary flag can stay a boolean.
- Define variant cases once and build values with the union's constructors, called through the union: `Step.Continue({ cursor })`, `Event.cases.Started.make({ runId })`. Do not write `_tag` literals at call sites, destructure constructors into locals, or write parallel factory functions.
- Check one case with the union's guard, such as `Event.guards.Started(event)` or `Step.$is("Continue")(step)`, not `event._tag === "Started"`. Decode unknown input with a schema before you check its tag.
- Use `Option<A>` for a value that may be absent, and `Schema.Option(A)` for its schema. Do not use `null`, `T | null`, `Schema.NullOr`, or another sentinel for it. Return a lookup that can miss as an `Option`. Optional record keys use `Schema.optionalKey`. Convert nullable wire, storage, and host values to `Option` where they enter the application. A React component that returns `null` is not model state.
- Name an `Option` binding `maybeUser`, and the present value `user` after you match it. Do not rename fields an external API defines.
- Decode an unknown value once, at the boundary that owns it, and pass the typed value inward. Do not repeat `typeof` or property checks on values a schema, constructor, or type already guarantees.

### Errors, time, and randomness

- Give each failure reason its own `Schema.TaggedError` with the data a caller needs, such as `SnapshotGap { expectedSequence, receivedSequence }`. Do not tell reasons apart with a message string on one shared error. A union type alias may group a module's errors. One tagged error may wrap an external library's error when callers handle it as one reason.
- Do not use try/catch in Effect code. Wrap throwing code with `Effect.try` and promises with `Effect.tryPromise`, and map the failure to a tagged error. try/catch is fine where Effect is not available, such as a synchronous third-party callback.
- Read time through `Clock.currentTimeMillis` or `DateTime.now`. Get random values from `Random`, or from the `SecureRandom` service in `effect/crypto` for tokens and IDs, and provide `SecureRandom.layerWebCrypto`. Do not call `Date.now()`, `new Date()`, `Math.random()`, or `crypto.randomUUID()`. Code with no Effect context, such as a schema default, may use the `SecureRandom.*Unsafe` functions.

### Control flow

- Do not use `switch`. Dispatch on a union with its matcher, such as `Event.match` or `Step.$match`, or with `Match.tagsExhaustive`. For a partial match, name the fallback with `matchOrElse` or `Match.orElse`.
- Set a match's result type once, on the match or the function's return type. Do not annotate or cast each branch.
- Do not nest ternaries. Use a match for named cases or a braced if/else. One short two-way ternary is fine.
- Use a braced early return only for a precondition, stale input, or another stop case. Write two ordinary alternatives as a braced if/else.

### Collections

- Import Effect modules that share a name with a global under that name, such as `import { Array, Record } from "effect"`. Do not alias them. Reach the native ones through `globalThis`, such as `globalThis.Array.isArray(input)`.
- Test emptiness with `Array.isReadonlyArrayEmpty` or `Array.isReadonlyArrayNonEmpty`, not `.length === 0` or `.length > 0`. Use `Array.match` when both cases produce a value. A length used as a count is fine.
- Build collections with `map`, `flatMap`, `filter`, `filterMap`, `findFirst`, `reduce`, and `makeBy` instead of a `for` loop with a `let` accumulator. Pass a type guard to `filter` so the narrowed type carries through. A loop is fine for effects with an early exit, a stateful algorithm over a mutable buffer, or a measured hot path.
- A predicate passed to `filter`, `find`, `some`, or `every` only computes its answer. It does not change any state.

### Functions, types, and comments

- Inline single-use logic at the call site. Extract a helper only when it is reused, hides a complex boundary, or names a domain decision so the caller reads as the use case.
- After a function's main subject, pass related parameters as one readonly object, such as `importBatch(journal, { remoteId, nextSequence, entries })`. Do this when two parameters share a type or a call reads as a row of unlabeled values. One or two obvious parameters and callbacks whose shape an API fixes stay positional.
- In `Effect.gen`, bind a service before you call it: `const users = yield* UserRepo.Service`. Do not write `yield* (yield* UserRepo.Service).get(id)`.
- Use `pipe` when it keeps the transformed value in view. Use a direct call when a pipe would wrap only one call.
- Let TypeScript infer types. Annotate exports and code that inference makes unclear. Use named types directly, and compute a type with indexed access or `Extract` only when nothing direct works. Do not use `any`.
- Write a comment only for a fact the code cannot show, such as a browser quirk, a timing constraint, or a library bug. Prefer a clearer name to a comment that narrates the code.

### Saving a correction

When the user corrects code or states a preference that should apply beyond the current task, finish the fix first. Then draft a new rule or a change to an existing one in this section. Check that it does not repeat or contradict a rule here. Show the exact text and ask Save, Revise, or Skip with the question tool. Edit this file only after the user picks Save.

### Reviewing changes

Use the `effect-review` skill before you commit TypeScript, or when the user asks for a review.

## Credit

Most reference material is adapted from Kit Langton's [`effect` skill](https://github.com/kitlangton/skills) and [effect-solutions](https://github.com/kitlangton/effect-solutions), both MIT licensed. See [NOTICE.md](NOTICE.md). Several code rules are adapted from [devinjameson/effect-traits](https://github.com/devinjameson/effect-traits) at commit `c9eead0d3b27d25e12974eb38e5b5db8b0e8542c`.
