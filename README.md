# IncidentOps

IncidentOps gives an on-call team a shared answer to three questions during a service disruption. Which service is affected? Who owns the investigation? What evidence says it recovered? The incident queue, recovery metrics and audit history all read from the same MongoDB records.

**Frigga Cloud technical assessment** · [Watch the captioned demo (MP4)](docs/demo/incident-workflow.mp4) · [Follow the walkthrough](docs/DEMO.md) · [Read the verification ledger](docs/TESTING.md#release-qa--december-11-2026)

## Live Demo

[https://incidentops-5yrq.onrender.com](https://incidentops-5yrq.onrender.com)

Hosted on Render (Free tier) with MongoDB Atlas (M0). The free instance spins down after inactivity, so the first request after a quiet period can take up to a minute. The candidate provides reviewer access privately. The hosted workspace has a reviewer and an eligible synthetic engineer.

On December 12, 2026, a fresh reviewer session reported a synthetic incident, assigned the engineer and advanced it from Open through Resolved over HTTPS. Reloading the detail page showed the recovery note and six attributed events. At that point the dashboard showed one active incident and one resolved incident. [Hosted verification and CI evidence](docs/ROADMAP.md#hosted-verification--december-12-2026)

## Screenshots

![Operations overview showing four active incidents, one resolved incident, a 40-minute mean time to resolve and the recent queue](docs/screenshots/overview-desktop.png)

The fresh seed includes five incidents, one at each lifecycle stage. The severity breakdown counts only active incidents. The mean uses only resolved incidents, so its initial sample is one.

![An identified payout-worker incident showing its assigned engineer, the next transition and three attributed timeline entries](docs/screenshots/incident-desktop.png)

The same investigation fits a narrow screen. [Tablet overview](docs/screenshots/overview-tablet.png) · [Mobile overview](docs/screenshots/overview-mobile.png) · [Mobile queue](docs/screenshots/queue-mobile.png) · [Mobile incident detail](docs/screenshots/incident-mobile.png)

## What a responder can do

| Task | Behavior |
| --- | --- |
| Triage the queue | Search report titles and descriptions by word. Combine service, assignee, severity and status filters. Sort by recent activity or severity, with Critical first. The URL preserves the queue view. |
| Report and assign | Record the impact, service and severity. The server identifies the reporter. An Open incident can be unassigned. Investigation requires an assigned engineer. |
| Work through recovery | Follow **Open → Investigating → Identified → Monitoring → Resolved**. Record the suspected cause, mitigation and recovery evidence at the last three steps. Resolution closes the record. |
| Hand off an investigation | Read who acted, when, and what changed. Assignment changes show the previous and new owner. A stale save retains the draft for review against the latest revision. |
| Maintain the catalog | Administrators create services and edit names or descriptions. Engineers can browse the catalog and select services when reporting. Both roles can work any active incident. |

## Architecture and technology

```mermaid
flowchart LR
    UI["React 19 + React Router 7"] -->|"Same-origin /api/v1"| API["Node 24 + Express 5"]
    API -->|"Mongoose 9"| Domain["Users, services, incidents and events"]
    API -->|"connect-mongo"| Sessions["Browser sessions"]
    Domain --> DB[("MongoDB 8 replica set")]
    Sessions --> DB
```

Vite 8 proxies API calls in development. For the built app, Express serves both the React bundle and the JSON API. Two npm workspaces share JavaScript ES modules and one lockfile. Zod validates request shapes. Supertest and Playwright exercise the HTTP and browser entry points.

**One revision, one event.** The service updates an incident and inserts its actor-attributed event in one MongoDB transaction. It prepares the response detail before commit, so a failed reference lookup can roll back both writes. Separate event documents allow the full history to be paged independently. The cost is a replica set even for local development.

**Two responders, one winning edit.** Each editor submits the revision it read. If one responder resolves revision 4, another edit based on revision 4 receives `409 STALE_VERSION`. Only the winner produces event 5. For new reports, a reporter-scoped draft key makes an identical retry return the existing incident. [Architecture and source map](docs/ARCHITECTURE.md)

## Run locally

Use **Node.js 24.x**, **npm 11** and **Docker with Compose** on a trusted development machine. Run these commands from the repository root.

```sh
docker compose up -d --wait
npm ci
cp .env.example .env
```

Before seeding, fill the three blank secret fields in the ignored local `.env`. Use a fresh random session secret and two separate private demo passwords.

| Variable | Local configuration |
| --- | --- |
| `MONGODB_URI` | Keep the template value for the bundled replica set on loopback port 27187. The seed CLI accepts this local database. |
| `SESSION_SECRET` | At least 32 characters. Used by Express to sign the session cookie. |
| `DEMO_ADMIN_PASSWORD`, `DEMO_ENGINEER_PASSWORD` | 16–256 characters each. Used when the seed first creates the local accounts. |
| `APP_ORIGIN` | Keep `http://localhost:5173` for Vite. Origin checks include the port. |
| `PORT`, `NODE_ENV` | Keep `3000` and `development` for this setup. The Vite proxy targets port 3000. |
| `TRUSTED_PROXY_IP` | Leave blank locally. Hosting behind a TLS terminator requires an explicitly trusted immediate proxy IP and a canonical HTTPS origin. |

```sh
npm run seed
npm start
```

In a second terminal run `npm run dev` and open [the local workspace](http://localhost:5173). For an engineer, sign in as `sam@incidentops.example` or `nia@incidentops.example` with your configured engineer password. For catalog administration use `admin@incidentops.example` with your admin password. All three identities are synthetic. Rerunning the seed fills missing fixtures and preserves existing accounts, passwords and investigations.

**Built-client preview.** Stop the development servers, run `npm run build`, then run `APP_ORIGIN=http://localhost:3000 npm start` and open [the built workspace](http://localhost:3000). Keep development mode for demo accounts. Stop the app with Ctrl-C and use `docker compose stop` to retain the local database volume.

## Database and HTTP API

MongoDB stores users, services, sessions, incidents and incident events. Incidents reference a service, reporter and optional assignee. A unique index on incident ID and version prevents duplicate events at a revision. A text index powers queue search. Analytics groups incidents by status and severity and computes the mean elapsed time from report to resolution. With zero recoveries the API returns a null mean and the UI displays a dash.

| Under `/api/v1` | Purpose |
| --- | --- |
| `/auth/session`, `/auth/login`, `/auth/logout` | Bootstrap a browser session, authenticate and sign out. |
| `/services`, `/services/:id`, `/users/assignees` | Read the catalog and engineer directory. Admin-only service writes use POST and PATCH. |
| `/incidents`, `/incidents/:id` | Page through reports, create a report, read detail or edit an active incident. |
| `/incidents/:id/transitions`, `/incidents/:id/activity` | Apply the next legal transition or read history in descending revision order. |
| `/analytics/summary` | Fetch all-time counts, active severity buckets and mean resolution minutes. |

The [REST contract](docs/API.md) lists methods, roles, filters, payloads, response shapes and recoverable errors.

## Authentication and security

- Passwords are hashed with Argon2id. Login is rate-limited per IP. Unknown and known accounts both perform password verification and receive the same error on failure.
- The browser bootstraps a short-lived session before login. Writes require the configured origin and a session-bound CSRF header. Login rotates the session ID and CSRF token. Logout destroys the server session.
- Sessions have an eight-hour authenticated deadline. Cookies are HttpOnly, SameSite=Lax and Secure in production. The server reloads the account for authorization and rejects demo accounts in production.
- Server-side field allowlists, a 32 KiB JSON limit, bounded paging and explicit response projections constrain input and disclosure. Errors carry a request ID. Helmet supplies security headers. The local Mongo port binds to loopback.

## Verification

**Release QA recorded December 11, 2026** on macOS arm64, Node 24.22.0, npm 11.19.1 and the pinned local replica set. The database suites use uniquely named disposable databases. Build the client before running the browser suites.

| Check | Recorded result |
| --- | --- |
| `npm test` | **19 passed**. Covers lifecycle rules, HTTP authorization, write races, rollback and session handling. |
| `npm run test:browser` | **10 Chromium tests passed**, including the two-role report-to-resolution journey and stale-draft recovery. |
| Targeted cross-browser checks | **3 Firefox and 3 WebKit tests passed**. Scope includes responsive keyboard navigation, queue recovery and validation, and the two-role journey. |
| `npm run lint`, `npm run format:check`, `npm run build` | All passed. The build reported four dependency module-directive notices. |
| `npm audit`, `npm audit --omit=dev` | Both reported zero known vulnerabilities at the time of the checks. |

```sh
npm test
npm run lint
npm run format:check
npm run build
npx playwright install chromium firefox webkit
npm run test:browser
npm run test:browser -- --browser=firefox --grep 'dashboard renders|queue recovers|admin catalog'
npm run test:browser -- --browser=webkit --grep 'dashboard renders|queue recovers|admin catalog'
```

[Clean-checkout results](docs/TESTING.md#submission-rehearsal--december-11-2026) · [CI workflow](.github/workflows/ci.yml) · [Backend tests](server/test/backend.test.js) · [Browser tests](e2e/workspace.spec.js)

## Five Frigga CodeZero activities

The candidate used standalone Codex for application development and testing. All five assessment reviews took place in the Frigga CodeZero VS Code extension with the Codex provider. Claude assisted with production deployment. The independent checks below establish what happened when each suggestion reached the design or implementation.

| Activity | Extension contribution | Independent verification |
| --- | --- | --- |
| 1 · Architecture | Flagged terminal timestamp and audit invariants, first-login CSRF bootstrapping and the need for early transaction proof. | Reviewed the contracts and exercised a two-collection commit and abort on a disposable replica set. |
| 2 · Lifecycle | Identified invalid boundary inputs and suggested observing the losing transaction retry. | Tested all 25 state pairs and both race orders. The losing callback read revisions 4 and 5. Only one winning event persisted. |
| 3 · API and MongoDB | Found a post-commit response read, a stale note carrying into recovery and a gap in expiry coverage. | Forced a reference failure and checked rollback, exercised the stale note in two browser sessions, and tested expiry with a live store row. |
| 4 · React integration | Traced draft leakage across accounts, overlapping catalog edits and stale search text after Back. | Chromium regressions verified draft disposal, disabled competing edits during save and restored search/filter state. |
| 5 · Release security | Found production origin fallback and invalid session deadlines. | Backend checks rejected invalid production origins and denied protected reads for expired, missing or malformed deadlines. |

[Original prompts, candidate decisions, revisions and outcomes](docs/CODEZERO-LOG.md)

## Limits and next steps

The application serves one trusted team. Resolution is terminal, search is word-based and analytics cover all time. Supporting reopened incidents would require deciding how a second recovery period contributes to the mean. Multiple server instances would need shared rate limiting.

Actual Safari and screen-reader use remain unverified. The December 11 local replica-set checks and the December 12 Render and Atlas checks are recorded separately. [Assessment matrix](docs/REQUIREMENTS.md) · [Release handoff](docs/ROADMAP.md)
