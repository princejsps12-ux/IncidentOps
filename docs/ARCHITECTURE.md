# Architecture and design decisions

IncidentOps runs as one Express application backed by one MongoDB replica set. React owns forms and navigation. The server owns authorization, valid state transitions, timestamps and audit writes. Vite proxies development API traffic to Express. Express serves the built client and reserves the API namespace for JSON responses. [Architecture diagram](../README.md#architecture-and-technology) · [HTTP contract](API.md)

## Source map

| Location | Responsibility |
| --- | --- |
| [main.jsx](../client/src/main.jsx), [api.js](../client/src/api.js), [ui.jsx](../client/src/ui.jsx) | Browser routing, account/session state, same-origin requests and shared controls. |
| [Overview.jsx](../client/src/Overview.jsx), [Incidents.jsx](../client/src/Incidents.jsx), [Services.jsx](../client/src/Services.jsx) | Dashboard and queue, report and investigation forms, service catalog. |
| [app.js](../server/src/app.js), [inputs.js](../server/src/inputs.js), [views.js](../server/src/views.js) | HTTP routes, session and origin checks, field allowlists and public response shapes. |
| [lifecycle.js](../server/src/lifecycle.js), [incidents.js](../server/src/incidents.js) | State and revision checks, transaction boundaries, retry handling and dashboard aggregation. |
| [models.js](../server/src/models.js), [seed.js](../server/src/seed.js), [start.js](../server/src/start.js) | Mongoose schemas and indexes, repeatable synthetic fixtures and loopback startup. |

## Persistence

| Collection | What the application relies on |
| --- | --- |
| `users` | Unique email, display name, role and Argon2id hash. Ordinary queries omit the hash. A session identifies the user for each protected request. |
| `services` | Unique uppercase service key, name, description and version. Renaming a service preserves incident references because they point to its ID. |
| `incidents` | Service, reporter and optional assignee references, original-report fingerprint, severity rank, status, version and server timestamps. A unique reporter/report-key index identifies retries. A title/description text index supports word search. Update-time and status/update-time indexes include the ID as a tie-breaker. |
| `incidentevents` | Mongoose collection for the `IncidentEvent` model. Each document stores the incident ID, resulting version, actor, timestamp, kind, changed fields and optional note. The unique incident/version index also supports newest-first paging. |
| `sessions` | connect-mongo stores session data and expiry in MongoDB. The application checks a separate absolute deadline on requests. |

## Lifecycle and authority

| Move | Precondition or effect |
| --- | --- |
| Report → Open | Derive reporter from the session. Validate service and any assigned engineer. Commit revision 1 and a creation event. |
| Open → Investigating | Require an assigned engineer. An initial note is optional. |
| Investigating → Identified | Require a note identifying the suspected cause. |
| Identified → Monitoring | Require a note describing the mitigation under observation. |
| Monitoring → Resolved | Require a recovery note. Use the same instant for the event, update and resolution timestamps. |

Any authenticated team member may act on an active incident. Assignment identifies the responsible engineer, while each event identifies the person who actually changed the record. An active investigation must retain an engineer. Resolution is terminal. The API exposes separate edit and transition operations and restricts catalog writes to administrators.

## Write consistency and retries

1. The HTTP layer validates the body and permitted fields. For an edit or transition, the transaction loads the current incident and checks the expected version before checking terminal status.
2. The service validates the change and any new references, increments the version, and saves with a predicate on the previous version. It inserts one event using the same database session.
3. Before commit, the service loads the references needed in the response. A failed event insert or reference lookup aborts the transaction. Express returns the detail after commit.
4. A concurrent write can cause the driver to retry the callback. The callback rereads the incident. A stale version produces a conflict and adds no event. The client fetches the latest revision for review and keeps a transition note associated with its intended target.

A report uses a client-generated key scoped to its reporter. The service compares the stored SHA-256 fingerprint of normalized report fields on duplicate submission. An identical replay returns the current detail with HTTP 200. Reusing the key with different content returns HTTP 409.

Separate events retain the full timeline and let the client page history without loading it into every incident read. This costs an extra write and makes a replica set a development dependency. The integration suite verifies both winning write orders and rollback using MongoDB. [Backend verification](TESTING.md)

## Read paths and operational boundaries

- The queue combines parsed filters on the server. Pagination uses update time and ID for deterministic ties on a fixed dataset. Changes between page reads can move rows. Browser history restores the URL filters.
- Analytics aggregates the incident collection. The mean divides the sum of resolved durations in milliseconds by the number of resolved incidents and by 60,000. A zero-sized sample returns null. The client rounds displayed minutes to one decimal place.
- Session bootstrap saves an anonymous session with a ten-minute deadline. Login persists a regenerated session and token with an eight-hour deadline. Logout destroys the session. Both login and bootstrap have process-local rate limits.
- Errors return a correlation ID and a public error envelope. The local server binds to loopback. The production configuration requires a canonical HTTPS origin and secure cookies. A trusted immediate reverse proxy must overwrite forwarded headers. Deployment and distributed rate limiting remain outside the verified topology.
