# IncidentOps

IncidentOps is a single-team React and Express application for reporting, assigning, investigating and resolving service disruptions. Administrators maintain the service catalog. Engineers and administrators share the incident queue. The overview shows service recovery metrics, the queue supports filtering and sorting, and incident detail keeps an attributable timeline of every write.

## Run locally

Use Node 24, npm 11 and Docker with Compose. From the repository root:

1. Run `docker compose up -d --wait` and `npm ci`.
2. Copy `.env.example` to `.env`. Set a random session secret of at least 32 characters and separate private demo passwords of at least 16 characters. Keep the file private.
3. Run `npm run seed` and `npm start`. The API listens on 127.0.0.1:3000 under `/api/v1`. Demo logins are `admin@incidentops.example`, `sam@incidentops.example` and `nia@incidentops.example`. The engineers use the engineer demo password. Rerunning the seed preserves existing users and reports.
4. In another terminal, run `npm run dev` and open **http://localhost:5173**. Sign in with the configured demo account. Administrators see **Manage services** and engineers see the read-only **Service catalog**. For a single-process preview, run `npm run build`, set `APP_ORIGIN=http://localhost:3000`, restart the API, and open localhost:3000.
5. Run `npm test`, `npm run lint`, `npm run format:check`, and `npm run build`. Install Chromium via `npx playwright install chromium`, then run `npm run test:browser`. The tests use separate disposable databases and private synthetic logins. To stop the database while retaining demo data, run `docker compose stop`.

## Screenshots

- Overview · [Desktop](docs/screenshots/overview-desktop.png) · [Tablet](docs/screenshots/overview-tablet.png) · [Mobile](docs/screenshots/overview-mobile.png)
- Incident detail · [Desktop](docs/screenshots/incident-desktop.png) · [Mobile](docs/screenshots/incident-mobile.png)
- Incident queue · [Mobile](docs/screenshots/queue-mobile.png)

## Session configuration

Local demo passwords must be 16–256 characters. The seed CLI accepts only the supplied local replica-set URI and refuses production. Production rejects new logins and existing sessions for accounts in the reserved demo email domain. Provision individual accounts separately for any future hosted use.

Production startup requires an explicit canonical HTTPS origin. For TLS termination set `TRUSTED_PROXY_IP` to the single immediate proxy IP, and `APP_ORIGIN` to the public HTTPS origin. The proxy must overwrite forwarded headers and be the only ingress from its trusted address. An empty proxy setting trusts no forwarded headers.

## Scope and evidence

The [test ledger](docs/TESTING.md) covers the HTTP workflows, transaction retry and rollback evidence. The [assessment matrix](docs/REQUIREMENTS.md), [architecture](docs/ARCHITECTURE.md), [CodeZero evidence](docs/CODEZERO-LOG.md), and [roadmap](docs/ROADMAP.md) track delivery. This local development setup uses a loopback-only MongoDB port and assumes a trusted machine. Local release QA covers Chromium and selected Firefox and WebKit workflows. Release CI and public submission remain pending.
