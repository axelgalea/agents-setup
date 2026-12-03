# HTTP clients

Read this when you write outgoing HTTP calls, an API adapter, status handling, HTTP retries, or rate limiting.

Use the Effect HTTP client from `effect/http`: `HttpClient`, `HttpClientRequest`, `HttpClientResponse`, and `FetchHttpClient`. Effect marks these modules unstable, so their APIs can change between releases. Check `repos/effect/packages/effect/src/http` after an upgrade.

## Adapter shape

An adapter service owns the whole boundary: build the request, attach auth, run it, check the status, decode the body, map every failure to a domain error, and retry where the operation is idempotent.

```ts
export const Repo = Schema.Struct({ id: Schema.Int, full_name: Schema.String })
export interface Repo extends Schema.Schema.Type<typeof Repo> {}

export class GitHubError extends Schema.TaggedError<GitHubError>()("GitHub.Error", {
  operation: Schema.String,
  cause: Schema.Defect(),
}) {}

export interface Interface {
  readonly getRepo: (owner: string, name: string) => Effect.Effect<Repo, GitHubError>
}

export class Service extends Context.Service<Service, Interface>()("@app/GitHub") {}

export const layer = (token: Redacted.Redacted) =>
  Layer.effect(
    Service,
    Effect.gen(function* () {
      const client = (yield* HttpClient.HttpClient).pipe(
        HttpClient.mapRequest(HttpClientRequest.prependUrl("https://api.github.com")),
        HttpClient.mapRequest(HttpClientRequest.bearerToken(Redacted.value(token))),
        HttpClient.mapRequest(HttpClientRequest.acceptJson),
        HttpClient.filterStatusOk,
        HttpClient.retryTransient({ schedule: Schedule.exponential("200 millis"), times: 3 }),
      )

      const getRepo = Effect.fn("GitHub.getRepo")(
        function* (owner: string, name: string) {
          const response = yield* client.get(`/repos/${owner}/${name}`)
          return yield* HttpClientResponse.schemaBodyJson(Repo)(response)
        },
        Effect.mapError((cause) => new GitHubError({ operation: "GitHub.getRepo", cause })),
      )

      return Service.of({ getRepo })
    }),
  ).pipe(Layer.provide(FetchHttpClient.layer))
```

Keep network calls out of business services and database transactions.

## Useful APIs

- `HttpClient.mapRequest(...)` and `mapRequestEffect(...)` configure a client once for every request.
- `HttpClientRequest.prependUrl`, `bearerToken`, and `acceptJson` set base URL, auth, and headers.
- `HttpClientRequest.bodyJson(...)` encodes a JSON body as an effect. `schemaBodyJson(schema)` encodes it through a schema.
- `HttpClient.filterStatusOk` or `HttpClientResponse.filterStatusOk` turns non-2xx responses into failures before decoding.
- `HttpClientResponse.schemaBodyJson(schema)` decodes the body. `schemaJson(schema)` decodes status, headers, and body. `schemaNoBody(schema)` decodes status and headers.
- `response.cookies.cookies` is an array in 4.2. Cookies with the same name can coexist if their domain or path differs. Use `Cookies.get(response.cookies, name)` or `Cookies.getValue(response.cookies, name)` for the last cookie set with that name. Use the array when domain or path matters.

## Retry and rate limits

`HttpClient.retryTransient(...)` retries transport errors, timeouts, and the statuses `408`, `429`, `500`, `502`, `503`, and `504`. It waits at least as long as a `Retry-After` header asks.

- Pass a `schedule`. The default is `Schedule.forever`, which has no delay, so `retryTransient({ times: 3 })` sends 4 requests back to back unless the server sends `Retry-After`.
- The default `retryOn: "errors-and-responses"` retries transient status codes with or without `filterStatusOk`, in either order. Keep `filterStatusOk` so the last non-2xx response fails instead of reaching the decoder.
- To stop retrying when the server asks you to wait beyond your retry budget,
  add `Schedule.while(HttpClient.retryAfterAtMost(max))` to the schedule.
  This stops the retry instead of sending it before the requested delay.

`HttpClient.withRateLimiter(...)` paces requests and learns from rate-limit and
`Retry-After` headers. It needs a `RateLimiter` plus an initial window, limit,
and key. It retries `429` without a limit by default. Set `times` to bound
those retries, or `0` to turn them off.
In 4.2, use `failsWith: "RateLimiterError"` to keep limiter failures typed as
`RateLimiterError`, or `failsWith: "HttpClientError"` to wrap them as transport
errors. Omitting the option returns raw limiter errors at runtime but includes
both error types in the inferred type.

Use an operation-level `Effect.retry(...)` when retry depends on domain errors, provider payloads, or idempotency rules. See [scheduling.md](scheduling.md).

## Raw fetch

Use raw `fetch` only for a platform transport, an API the Effect client cannot reach, or code that must not depend on unstable Effect modules. Keep it inside an adapter service.

```ts
export const request = Effect.fn("Provider.request")(function* (input: RequestInput) {
  const response = yield* Effect.tryPromise({
    try: (signal) => fetch(input.url, { signal, headers: input.headers }),
    catch: (cause) => new ProviderError({ operation: "Provider.request", cause }),
  })

  if (!response.ok) {
    return yield* new ProviderRejected({ operation: "Provider.request", status: response.status })
  }

  const json = yield* Effect.tryPromise({
    try: (): Promise<unknown> => response.json(),
    catch: (cause) => new ProviderError({ operation: "Provider.decodeJson", cause }),
  })

  return yield* Schema.decodeUnknownEffect(ResponseSchema)(json).pipe(
    Effect.mapError((cause) => new ProviderError({ operation: "Provider.decodeResponse", cause })),
  )
})
```

- Pass the `signal` from `Effect.tryPromise` to `fetch` so interruption cancels the request.
- Check the status before decoding the body.
- Type `response.json()` as `Promise<unknown>` and decode it with a schema. Do not cast it.
- Keep provider details needed for diagnosis, but redact secrets and private payloads.
