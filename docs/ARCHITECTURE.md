# Architecture decision record

**Review state.** Proposed Phase 1 baseline for one engineering team. The design targets a small, reviewable MERN application. The [API contract](API.md) defines the wire format and the [test plan](TESTING.md) defines the release evidence.

## Request path

```text
Browser · React Router pages and labeled forms
    ↓ same-origin /api/v1, session cookie and CSRF header on writes
Express routes → session and role checks → request schema → controller
    ↓
Domain service · lifecycle, assignment, revision, metrics
    ↓
Mongoose → MongoDB replica set
             ├─ users, services, sessions
             └─ incidents + incidentEvents (one transaction per incident change)
```

Use one Node process and one database for the assessment. Vite proxies the API during development. Express serves the Vite build in production, reserving the API prefix so unknown API routes return JSON. The browser owns form state, pending requests, and URL search parameters. The server owns incident state and all authorization decisions.

| Planned location | Responsibility |
| --- | --- |
| `client/src/pages` | Login, dashboard, services, incident queue, create and detail routes. |
| `client/src/components` | Labeled fields, error summary, pagination, status badges with text, timeline, and feedback states. |
| `client/src/api` | One fetch wrapper for credentials, CSRF, JSON parsing, field errors, cancellation, and session expiry. |
| `server/src/routes` and `controllers` | Map method/path and validated input to a service call and response. |
| `server/src/middleware` | Authentication, role checks, CSRF, body/query validation, and the common error handler. |
| `server/src/services` and `models` | Pure lifecycle rules, transactional incident writes, analytics aggregation, field constraints, and indexes. |
| `server/test` and `e2e` | Domain and API tests with isolated data, plus browser workflows against the built app. |

Use one npm lockfile and JavaScript ES modules. Select compatible supported releases when creating the workspaces, then verify installation on Node 24, production build output, and CI before documenting exact versions. The inspected runtime belongs to an LTS line and meets Vite's documented engine floor. [Node release table](https://nodejs.org/en/about/previous-releases) · [Vite setup guide](https://vite.dev/guide/)

## Data model

MongoDB generates ObjectIds for domain records. References below are ObjectIds. API responses serialize them as strings. Store instants as BSON dates in UTC. Let the server generate timestamps and versions. Trim text, reject empty required fields, and enforce both value and length constraints.

| Collection | Fields and constraints | Indexes and purpose |
| --- | --- | --- |
| `users` | `_id`, `displayName` (1–80), normalized `email` (max 254), `passwordHash`, `role` (admin/engineer), `createdAt`, `updatedAt`. Both roles can use the product. The seed provisions users with privately supplied passwords. | Unique `email` for login and concurrent duplicate prevention. Omit hashes from ordinary queries and all responses. |
| `services` | `_id`, immutable uppercase `key` (2–16 letters, digits or hyphens, first character a letter), `name` (1–80), `description` (0–500), `version` starting at 1, timestamps. Administrators can rename a service while existing incidents retain the same reference. | Unique `key` for catalog identity. Sort the small catalog by name then ID. |
| `incidents` | `_id`, `reportKey` (client-generated UUID), `title` (5–120), `description` (10–4000), required `serviceId`, `reporterId`, nullable `assigneeId`, `severityRank` (1 Critical, 2 High, 3 Medium, 4 Low), `status`, `version` starting at 1, `createdAt`, `updatedAt`, nullable `resolvedAt`. Wire values for severity and status are lowercase. | Unique `{reporterId:1,reportKey:1}` makes create retries identifiable. `{updatedAt:-1,_id:-1}` serves the default queue. `{status:1,updatedAt:-1,_id:-1}` serves status queues. One text index on title and description serves word search. |
| `incidentEvents` | `_id`, `incidentId`, integer `version`, `actorId`, `kind` (created/edited/transitioned), `at`, `changes` (allowlisted before/after fields), optional `note` (max 1000). A creation event carries the original report fields. Keep later deltas, including assignment, severity, service and status changes. | Unique `{incidentId:1,version:1}` gives each revision one event and supports ordered history in either direction. The application exposes append-only history. |
| `sessions` | Opaque signed session cookie refers to a Mongo-backed server session. Store user ID when logged in, CSRF token, and absolute expiry. Use the session adapter's fields for serialized session data and its BSON expiry date. | Session store primary key for lookup and single-field TTL on its expiry date. Check expiry on every request because TTL cleanup runs asynchronously. [MongoDB TTL indexes](https://www.mongodb.com/docs/manual/core/index-ttl/) |

Every writer, including the synthetic seed, must enforce the same resolution rules. Active incidents have a null `resolvedAt`. A Resolved incident requires a BSON date at or after creation, and a matching resolution event at its terminal version with actor, status delta and a trimmed recovery note of 1–1000 characters. Use one instant for the event, `resolvedAt` and `updatedAt`. Validate the resulting incident and event together before committing. Seed historical transitions through the same domain rules with deterministic fixture times.

One service can have many incidents. A report has one reporter and at most one assigned engineer. Each event belongs to one incident and one actor. Application services check that references exist and that each assignee has role `engineer`. The MVP provides no deletion or role-change route, which keeps historical references valid. A historical service link uses the stable key alongside the current display name.

Provision and verify expected indexes before smoke tests. Mongoose validation and unique database indexes cover different failure cases. Translate duplicate keys into domain conflicts. Add more compound indexes only after measuring a representative list query with `explain("executionStats")`. The initial small queue can sort filtered or text results in memory on the database server.

## Incident lifecycle

| Current | Permitted next state | Server precondition and effect |
| --- | --- | --- |
| Creation | Open | Derive reporter from the session. Validate the service, severity and any assigned engineer. Write version 1 and the creation event. |
| Open | Investigating | An engineer is assigned. An assignment can be made on the preceding edit. |
| Investigating | Identified | A nonblank note identifies the suspected cause. |
| Identified | Monitoring | A nonblank note describes the mitigation being observed. |
| Monitoring | Resolved | A nonblank note records recovery evidence. Set `resolvedAt` to the transition instant. |
| Resolved | Terminal | Preserve fields and history for metrics and review. |

Both signed-in roles can edit any active incident in the shared queue. Assignment records responsibility and the event records the person who acted. Only an Open incident may be unassigned. Reassigning an active investigation requires another valid engineer. Status changes use the transition route. Skips, repeats, backward moves and edits after resolution receive a conflict. Invalid fields or missing prerequisites receive field-level validation errors. Recovery that fails after resolution would require a new report in this release.

## Write consistency and retries

1. Validate the caller, field allowlist, and input types. Load the current incident and references in a transaction. Check the submitted version before applying the lifecycle and edit rules.
2. Update with a predicate on incident ID and the expected version. Increment once, set the server time, and insert one event with the resulting version using the same database session. An empty edit is a validation error. A failed event insert aborts the incident change.
3. Use the driver's transaction helper for transient transaction retries. The callback only performs transactional database work. Re-read the revision on every callback retry before checking terminal state. Return success only after commit. A stale caller gets `409 STALE_VERSION`. The UI preserves the draft and fetches the latest version for review.
4. For creation, keep one report key per draft across double-clicks and ambiguous network retries. Compare the stored SHA-256 fingerprint of normalized creation fields. An identical replay returns 200 with current detail. Changed content returns `409 REPORT_KEY_REUSED`. The client can open the saved report. The event count stays at one for creation.

A bounded embedded timeline would give simple single-document updates, but would discard old entries after the cap. Separate event documents preserve the full audit trail and paginate independently. The cost is a replica-set requirement for local integration tests and an extra write per change. Atlas and the test setup must demonstrate rollback before this choice is accepted in implementation. [MongoDB transaction semantics](https://www.mongodb.com/docs/manual/core/transactions/)

## Authentication and operational boundaries

- Use an established session middleware with a Mongo store. Resolve the current user and role on protected requests. Hash passwords with Argon2id and a unique random salt per password. Start at 19 MiB, time cost 2, parallelism 1 and measure on the target runtime. Return one login error for invalid credentials and bound work with a per-IP login limiter. [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- Bootstrap a short-lived anonymous session with a synchronizer token. Require the token header on every mutation including login and logout. Rotate the session ID and CSRF token at login, expire authenticated sessions after eight hours, destroy the session at logout and clear the cookie. Mark cookies HttpOnly, SameSite=Lax, host-only and Secure under HTTPS. Session/bootstrap responses use `Cache-Control: no-store`. [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- Keep browser traffic same-origin. Check the configured origin on browser writes. Use security headers, a JSON body limit of 32 KiB, schema allowlists, and bounded queries. Build Mongo filters from parsed scalars. Render report text as plain text in React.
- Keep Atlas credentials and session secrets on the server. Apply least-privilege database access, restrict network access, and fail startup with redacted configuration errors. Request logs contain a request ID, route template, method, status, and duration. Map unexpected errors to an opaque error with a correlation ID.
- A process-local login limiter fits the single-instance MVP. Multiple replicas would need a shared limiter. All authenticated users can read team incidents. A separate tenancy and access model would be required for unrelated customers.

## Analytics and client behavior

The all-time dashboard reads the same incidents as the queue. Count active incidents by excluding Resolved, report all five status buckets, and count active incidents in each severity bucket. Include zero-count buckets. For resolved incidents compute `meanResolutionMinutes = sum(resolvedAt - createdAt) / resolvedCount / 60000`, using milliseconds for the subtraction. Return the resolved count and a null mean when the count is zero. Round only in the UI. This measures report-to-resolution time.

The queue stores filters, sort and page in the URL. Changing a filter starts at page 1. Cancel superseded requests. The detail page shows the incident, current revision, allowed next action, and paged timeline. A visible success message follows a confirmed write. Preserve input after errors. Distinguish loading from an empty queue, empty search results, and a failed fetch. Associate field messages with labels, move focus to an error summary on failed submission, and announce changes. On a narrow screen, preserve access to every action and express severity and status in text as well as color.
