# Application Layer (Application Orchestration)

This layer is DDD's **application service layer**: the business entry points converge here. It coordinates domain objects, repository interfaces and infrastructure interfaces to carry out a complete business action, and owns the transaction boundaries; the SQL and Redis implementations are in `infrastructure`, and pure domain rules are in `domain`.

In the monolith, this layer is the business entry point the three binaries share: the server's handlers, the worker's jobs and the listener's event handling all call the Services / UseCases here directly, without crossing any network boundary.

## Current Subpackages

| Subpackage | Form | Responsibility |
| --- | --- | --- |
| `session/` | Service | The session core: opening sessions, signing tokens, verifying tokens, refreshing, signing out, revoking. Every sign-in method ends here |
| `wallet/` | UseCase | Wallet login (Sign-In with Ethereum); the first sign-in registers the user automatically |
| `passkey/` | UseCase | Passkey (WebAuthn) registration and sign-in |
| `oauth/` | UseCase | The OAuth 2.1 authorization server for `/mcp`: authorization, consent, token exchange |
| `apikey/` | Service | Creating, verifying and revoking API keys |
| `user/` | Service | Reading users + Redis cache; recording sign-ins (updating the last sign-in time and clearing the cache) |

## The Session Core and the Sign-In Methods

```text
wallet ──┐
passkey ─┼──▶ session.Service ──▶ domain/auth.SessionStore (Redis)
oauth ───┘         │
                   └──▶ pkg/auth/jwt (signing / verification)
```

- A sign-in method only proves "who this is", then calls `session.Service.Start`; it doesn't sign tokens and doesn't touch `SessionStore`. So however the user signs in, the tokens and the session are the same, and signing out and revoking have a single implementation.
- Adding a sign-in method (email and password, third-party sign-in): create a new package that depends on `user.Repository` and on a narrow interface defined in that package

  ```go
  // SessionStarter opens the session a sign-in ends in.
  type SessionStarter interface {
      Start(ctx context.Context, userEntity *user.User) (*session.TokenPair, error)
  }
  ```

  then pass it the browser session's `session.Service` in `bootstrap/assemble.go`. `Start` rejects deactivated accounts; sign-in methods need not (and cannot) get around that.
- After a successful sign-in, the sign-in method calls `user.Service.RecordLogin` through a narrow `LoginRecorder` interface defined in its package, not the repository's `UpdateLastLogin` directly: `user.Service` also clears the user it has cached, so queries don't return a stale last sign-in time.
- Each token purpose has its own `session.Kind` (token type + an optional `aud`) and its own `session.Service` instance, all sharing one `SessionStore`: the browser session is `session.Browser()`, MCP authorization is `oauth.SessionKind`. Tokens of different `Kind`s are not interchangeable, and `RevokeAll` ends all of a user's sessions and authorizations at once. For a new token purpose, add a new `Kind`; don't add a switch to an existing one.

## The Two Forms

- **Service**: business logic of a single domain, or a cross-cutting capability, with no transaction orchestration. Exposed as a `Service` interface + `NewService`, in the file `service.go`.
- **UseCase**: orchestration across domains, transactional guarantees, aggregating several data sources. Exposed as a `UseCase` struct (`{Business}UseCase` when a package has several), in the file `usecase.go`; transactions go through `TxManager.WithTx` (when the first UseCase that needs a transaction appears, construct one with `database.NewTxManager(db)` in `bootstrap/assemble.go` and pass it in); dependencies on other application packages are described by **narrow interfaces defined in the package itself**.

The test is "is there collaboration across domains or a transaction boundary", not "how many repositories it uses". CRUD that only forwards to a repository doesn't need wrapping just to fit the layers.

## Dependency Direction

```text
transport / scheduler / blockchain ──▶ application ──▶ domain (interfaces)
                                                          ▲
                                                  infrastructure (implementations)
```

- The application layer depends only on the interfaces `domain` defines and doesn't import `infrastructure`; the concrete implementations are passed in by `bootstrap/assemble.go` at startup.
- The application layer doesn't depend on HTTP DTOs, doesn't read the Gin context and doesn't touch cookies.

## Tests

- Each package's tests replace the domain ports with in-memory implementations: those several packages share (user repository, session store, challenge store, sign-in recorder) are in `internal/testkit/`, and those only one package uses stay in that package's tests.
- Time-dependent behavior such as expiry and grace periods uses the virtual clock of `testing/synctest`.
- `wallet` uses a `SessionStarter` stub that records calls; `passkey` and `oauth` are wired to a real `session.Service`, because they verify that "what you get is an ordinary session" and that "authorizations are revoked together with the session".
