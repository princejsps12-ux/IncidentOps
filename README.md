# IncidentOps

IncidentOps helps an engineering team answer three questions during a service disruption. Which service is affected? Who is investigating? What changed before the service recovered?

**Project status · December 10, 2026.** Phase 1 is ready for architecture review. This checkout contains the design, assessment matrix, test plan, and verified CodeZero architecture review. Application code, installation scripts, screenshots, and runtime results are scheduled in the [roadmap](docs/ROADMAP.md).

## The first demonstration

A settlement worker stops processing payouts. An administrator adds the worker to the service catalog. An engineer reports a High incident, assigns an investigator, and records the diagnosis and recovery checks. Another engineer refreshes the queue and sees who owns the incident. After resolution, the timeline explains each change and the dashboard includes the time to recovery.

| Screen | What the reviewer will be able to do |
| --- | --- |
| Sign in | Start a session as an administrator or engineer. |
| Services | Browse the catalog with either role. Administrators can create and edit services. |
| Incident queue | Report an incident, search by words, filter by severity, status, service or assignee, and page through sorted results. |
| Incident detail | Edit the report, assign an engineer, advance the investigation, and inspect its chronological history. |
| Dashboard | See outstanding work, the severity breakdown, resolved count, and mean resolution time with its sample size. |

## Reviewing this checkout

Open this directory in VS Code. Begin with the [scope and traceability matrix](docs/REQUIREMENTS.md), then read the [architecture](docs/ARCHITECTURE.md) and [HTTP contract](docs/API.md). The [testing plan](docs/TESTING.md) identifies the evidence for each workflow. The [CodeZero log](docs/CODEZERO-LOG.md) contains the first completed extension review and its verified findings.

You can inspect the Phase 1 baseline locally with `git status --short --branch`, `git log --oneline`, and `git ls-files`. Reading the design requires only Git and a Markdown viewer.

## Planned application setup

The application will use npm workspaces for a React/Vite client and an Express/Mongoose server on Node.js 24. Development will use a Vite API proxy. The production build will serve the client and API from one origin.

1. Provide a dedicated Atlas database, a database-scoped user, and a permitted client address. Use a separate disposable replica set for automated tests.
2. Copy [.env.example](.env.example) to a private `.env`. Supply the Atlas connection string and a high-entropy session secret. `APP_ORIGIN` is the exact browser origin. The sample targets the planned local Vite port.
3. Phase 2 will add the workspace lockfile, validated configuration, install and startup scripts, and a repeatable development seed with locally provided demo passwords. Phase 5 will verify the complete setup from a clean checkout and record the executed commands here.

## Current limitations

The intended MVP serves one team and uses manually reported incidents. The catalog keeps stable service references. Resolved incidents are read-only. Synthetic records will support a repeatable demonstration. Live monitoring, paging integrations, and multi-tenant isolation are outside this release.

Prince Pandey · Frigga Cloud Labs Software Developer Intern assessment · Submission due December 13, 2026 at 10:40 AM IST.
