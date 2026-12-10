# IncidentOps

IncidentOps is a single-team incident management API for reporting, assigning, investigating and resolving service disruptions. Administrators maintain the service catalog. Engineers and administrators share the incident queue. The backend is implemented and tested. The React/Vite workspace is reserved for the frontend phase.

## Run locally

Use Node 24, npm 11 and Docker with Compose. From the repository root:

1. Run `docker compose up -d --wait` and `npm ci`.
2. Copy `.env.example` to `.env`. Set a random session secret of at least 32 characters and separate private demo passwords of at least 16 characters. Keep the file private.
3. Run `npm run seed` and `npm start`. The API listens on 127.0.0.1:3000 under `/api/v1`. Demo logins are `admin@incidentops.example`, `sam@incidentops.example` and `nia@incidentops.example`. The engineers use the engineer demo password. Rerunning the seed preserves existing users and reports.
4. Start with `GET /api/v1/auth/session`. Keep the cookie and send the returned CSRF token and configured Origin when signing in. Use the rotated cookie and token for subsequent writes. See the [API contract](docs/API.md).
5. Run `npm test`, `npm run lint` and `npm run format:check`. Tests create a uniquely named disposable database on the local replica set. To stop the database while retaining demo data, run `docker compose stop`.

## Scope and evidence

The [test ledger](docs/TESTING.md) covers the HTTP workflows, transaction retry and rollback evidence. The [assessment matrix](docs/REQUIREMENTS.md), [architecture](docs/ARCHITECTURE.md), [CodeZero evidence](docs/CODEZERO-LOG.md), and [roadmap](docs/ROADMAP.md) track delivery. This local development setup uses a loopback-only MongoDB port and assumes a trusted machine. Production hosting, browser workflows, screenshots and public submission remain later work.
