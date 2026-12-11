# REST contract

All paths below are relative to `/api/v1`. An anonymous browser can bootstrap a session and log in. **Team** means an authenticated administrator or engineer in the single shared workspace. **Admin** means an authenticated administrator. A server middleware enforces the required role for each request.

## Authentication and catalog

| Method | Path | Access | Input and successful result |
| --- | --- | --- | --- |
| GET | `/auth/session` | Anyone | Returns 200 with `{user, csrfToken}` inside `data`. On a fresh browser request the server persists a short-lived anonymous session, emits its HttpOnly session cookie via `Set-Cookie`, and sets `Cache-Control: no-store`. Anonymous callers receive `user: null` and a token bound to an anonymous session. Signed-in users receive their own safe profile. New sessions must persist before a successful bootstrap or login response. |
| POST | `/auth/login` | Session with CSRF proof | Submit email and password with the CSRF header. Require the matching session cookie/token pair and expected origin. Missing or mismatched CSRF proof yields 403. On success regenerate the session, rotate the token, set the cookie and return 200 with the safe user and new token. |
| POST | `/auth/logout` | Team | Destroy session, clear cookie, return 204 with an empty body. The login page bootstraps a new anonymous session. |
| GET | `/users/assignees` | Team | Return 200 with engineer IDs and display names, ordered by name then ID. |
| GET | `/services` | Team | Return 200 with catalog entries ordered by name then ID, including each service's version. |
| POST | `/services` | Admin | Create from `key, name, description?`. Return 201 with the new service and version 1. A duplicate normalized key yields 409. |
| PATCH | `/services/:id` | Admin | Submit `expectedVersion` and changed `name` or `description`. Return 200 with the updated version. A conditional update prevents overwriting another administrator's change. |

Both roles can see the service catalog and engineer directory. Provisioning users is a local seed operation. The catalog exposes creation and editing for this release. Password hashes, other users' emails, and server session records never enter list responses.

## Incidents and analytics

| Method | Path | Access | Input and successful result |
| --- | --- | --- | --- |
| GET | `/incidents` | Team | Return 200 with summary rows and page metadata. Each row includes ID, title, severity, status, service summary, nullable assignee, update time and version. |
| POST | `/incidents` | Team | Submit `reportKey, title, description, severity, serviceId, assigneeId?`. Return 201 and the incident detail. The server supplies Open, reporter, timestamps and version. |
| GET | `/incidents/:id` | Team | Return 200 with the queue fields plus description, reporter summary, created and resolved timestamps. |
| PATCH | `/incidents/:id` | Team | Submit `expectedVersion` plus changed title, description, severity, serviceId, or assigneeId. Accept explicit null assignment in Open. Return 200 with updated detail. |
| POST | `/incidents/:id/transitions` | Team | Submit `expectedVersion, to, note?`. Apply the [lifecycle table](ARCHITECTURE.md). Return 200 with updated detail. |
| GET | `/incidents/:id/activity` | Team | Return 200 with event rows ordered by descending version and page metadata. Rows include revision, actor summary, time, kind, changed fields and note. |
| GET | `/analytics/summary` | Team | Return 200 with `activeCount, resolvedCount, byStatus, activeBySeverity, meanResolutionMinutes`. Scope is the entire workspace. |

The wire values for severity are `critical`, `high`, `medium`, and `low`. The wire values for status are `open`, `investigating`, `identified`, `monitoring`, and `resolved`. Domain IDs are 24-hex strings. All instants use ISO 8601 UTC. Revisions are positive integers. Omitted optional edit fields preserve their current values. Clients cannot supply actor, reporter, timestamps, new version, rank, or an audit entry.

## Queue query contract

| Parameter | Behavior |
| --- | --- |
| `q` | Up to 80 characters of words, digits and spaces. Trim whitespace and treat blank as no search. MongoDB text search matches words in title and description. Partial-word search is deferred. |
| `severity`, `status`, `serviceId`, `assigneeId` | Accept one value each. Combine filters with AND. `assigneeId=unassigned` selects null. |
| `sort` | Default `updated_desc` sorts by updatedAt descending, then ID descending. `severity_asc` sorts by rank ascending (Critical first), then updatedAt and ID descending. |
| `page`, `pageSize` | Integers. Page starts at 1, page size defaults to 20 and ranges from 1 to 50. Cap page at 1000. The same pagination rules apply to activity. |

Paged responses carry `meta: {page, pageSize, total, totalPages}` alongside `data`. A valid page beyond the result set returns an empty list and the true total. Stable tie-breakers make browsing a quiet queue repeatable. Updates between requests can move rows across pages. Catalog and assignee lists are intentionally unpaged for the small demo team.

## Responses, validation and recovery

Each nonempty success has `data`. Each failure has `error.code`, a safe human-readable `error.message`, and a `requestId`. Validation can include `error.fields` keyed by public field names. An identical normalized creation replay returns 200 with current detail. Changed content under the same reporter/key returns 409 REPORT_KEY_REUSED.

| Status | Application behavior |
| --- | --- |
| 400 | Malformed JSON, invalid path ID, unsupported or malformed query. |
| 401 | Authentication required or expired, or generic invalid credentials. |
| 403 | Wrong role, invalid CSRF token or disallowed request origin. |
| 404 | Unknown resource ID in the path or unknown API route. |
| 409 | Stale version, illegal transition, attempted edit after resolution, duplicate service key or repeat report key. |
| 413 / 415 | Body exceeds limit or write payload has unsupported media type. |
| 422 | Wrong body shape, unknown fields, invalid field lengths, no-op edit, missing transition note/assignee, or invalid referenced service/engineer. |
| 429 | Login throttled. Return a retry interval. |
| 500 / 503 | Unexpected failure or transient database unavailability. Return the correlation ID and safe message. |

All mutations require the session-bound `X-CSRF-Token` header and the expected browser origin. Accept JSON for mutations carrying a body. An empty logout body is valid. Protected routes authenticate before resource lookup. An authenticated session requires a valid future absolute deadline and a currently eligible account. Unknown query keys and raw client-provided Mongo filters are rejected. The UI prompts for login on 401, offers a fresh read on stale writes, and displays retry guidance for transient errors.

For example, an engineer viewing Monitoring at version 4 can submit a transition to Resolved with a recovery note and `expectedVersion: 4`. If another engineer already changed version 4, the response is 409 with `STALE_VERSION`. The second engineer sees the new incident and can review the original draft. The rejected request creates zero activity entries. A transition note remains tied to its chosen target. When a conflict changes the next target, the new note starts empty. When resolution wins, the version-5 response follows commit. A competing version-4 edit gets `STALE_VERSION` even though version 5 is terminal. The in-page conflict recovery fetches the latest detail and keeps the losing draft in component state. A full browser reload clears unsaved input.

Create, edit and transition prepare response detail using the write session. A failed reference read aborts the incident and event before commit.

## Implemented response shapes

IDs are strings, revisions and counts are integers, and timestamps are UTC strings. Objects below have only the listed fields. List responses return arrays of their row type inside `data`. The self profile includes email and role. Other people appear only as summaries.

```ts
type Person = { id: string, displayName: string }
type Profile = Person & { email: string, role: 'admin' | 'engineer' }
type Session = { user: Profile | null, csrfToken: string }
type ServiceRef = { id: string, key: string, name: string }
type Service = ServiceRef & { description: string, version: number }
type Severity = 'critical' | 'high' | 'medium' | 'low'
type Status = 'open' | 'investigating' | 'identified' | 'monitoring' | 'resolved'
type Row = { id: string, title: string, severity: Severity, status: Status, service: ServiceRef, assignee: Person | null, version: number, updatedAt: string }
type Detail = Row & { description: string, reporter: Person, createdAt: string, resolvedAt: string | null }
type Delta = { before: string | null, after: string | null }
type Activity = { version: number, actor: Person, at: string, kind: 'created' | 'edited' | 'transitioned', changes: Partial<Record<'title'|'description'|'severity'|'serviceId'|'assigneeId'|'status'|'resolvedAt', Delta>>, note: string | null }
type Dashboard = { activeCount: number, resolvedCount: number, byStatus: Record<Status,number>, activeBySeverity: Record<Severity,number>, meanResolutionMinutes: number | null }
type Success<T> = { data: T }
type Page<T> = Success<T[]> & { meta: { page: number, pageSize: number, total: number, totalPages: number } }
type Failure = { error: { code: string, message: string, fields?: Record<string,string> }, requestId: string }
```

Session bootstrap and login return Session. Logout returns 204. The engineer directory returns Person rows. Catalog writes return Service. Incident reads and writes return Detail, the queue returns Page<Row>, history returns Page<Activity> and analytics returns Dashboard.
