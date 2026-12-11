# Verification and test strategy

For the release results, start with [December 11 release QA](#release-qa--december-11-2026). Earlier entries record what was verified at each checkpoint. The test catalog describes intended coverage. Executed checks and remaining gaps appear in the dated entries.

## Test catalog

Use Node's test runner for pure server rules and Supertest against the real Express app for HTTP integration. Exercise Mongoose with a transaction-capable MongoDB replica set. Run Playwright against the built client served by Express for the critical end-to-end flows. A browser request stub is appropriate for transient feedback-state tests. Persistence, authentication, and lifecycle acceptance require the real backend.

| ID | Level and concern | Concrete checks and expected outcome |
| --- | --- | --- |
| T01 | Toolchain, configuration and build | Clean install from the committed lockfile. Verify ESLint, Prettier check, Vite production build and direct navigation to a nested React route. Missing required configuration fails startup without revealing secrets. |
| T02 | Sessions and CSRF, HTTP integration | From a fresh cookie jar, assert bootstrap returns Set-Cookie and no-store. Verify valid credentials without the matching token receive 403. Log in with the matching pair, then assert the first authenticated write rejects the old token and accepts the new one. Verify session ID rotation, reload current user, log out and reject old session. Check expired sessions, missing token, mismatched origin, role boundaries, identical login errors, 429 and production cookie/header settings. |
| T03 | Lifecycle and field validation, unit | Table-test all 25 pairs among the five statuses. Four forward edges are legal with all prerequisites. Check missing assignee/note, invalid references at the service boundary, whitespace and length limits, nullable assignment in Open, immutable Resolved state and repeat transitions. |
| T04 | MongoDB consistency and API contract | Verify create adds version 1 and event 1, edit and reassignment include before/after values, and each transition appends exactly one event. Race a resolution against an edit at the same revision. Exercise both winning orders. If resolution wins, check the stale edit receives STALE_VERSION before the terminal-state check, all three timestamps agree and the actor and recovery note survive. Expect one success, one 409 and one new event. Force the event insert to fail inside the transaction using a test-only stub at the insert boundary. Read both collections after abort. Retry creation with the same report key and confirm one incident, one creation event. |
| T05 | Service catalog, role enforcement and errors | Admin creates and renames, references survive rename, stale version conflicts, duplicate key conflicts, engineer write receives 403, anonymous read receives 401, and both roles can list. Check malformed IDs, unknown fields, wrong types, excessive bodies and unknown resource handling. |
| T06 | Queue and activity retrieval | Seed tied update times and all four severities. Combine search with status, service and assignee. Check unassigned, Critical-first sort, empty results, out-of-range pages, invalid enum/page size, and two adjacent pages without duplicate IDs on a fixed fixture. Verify history order and page counts. |
| T07 | Metrics, unit and database aggregation | Three reports: one unresolved, one resolved after 15 minutes, one after 45. Expect active 1, resolved 2, mean 30 minutes. Remove both resolved records in an isolated fixture and expect a null mean. Check all bucket counts and boundaries against the fixture, including valid zero-duration resolution. |
| T08 | Browser workflows and accessibility | Admin creates a service, engineer reports an incident for it, assigns an engineer, advances to Resolved and sees the event history and updated metrics after refresh. Try service management as an engineer. Use a second context to produce a stale edit and recover the draft. Exercise empty/error/success states, keyboard-only forms, labels, visible focus and text status. Check at 390px and 1280px, plus a throttled request for loading feedback. |
| T09 | Data setup and optional Atlas smoke | Seed two roles, multiple engineers, multiple services, and all statuses/severities. Use stable seed identifiers and insert missing fixtures transactionally. Rerun seed, preserve an edited record and compare counts. Check every seeded resolved incident has a valid timestamp and matching terminal recovery event. Inspect indexes. If Atlas hosting is chosen, run a create/transition/read there, restart the API and read back the record and its events. Record index names and redacted outcomes. |
| T10 | Release and dependency verification | Run full and production dependency audits against the lockfile, review findings and record dispositions. Check tracked files and history for credentials. Verify CI from a clean checkout, public URL, README steps, screenshots/demo, known limitations and all five actual CodeZero entries. |

## Isolation and execution order

1. Pure lifecycle tests use deterministic timestamps, fixtures for both roles and all enumerated values. Generate test-only passwords and session secrets at runtime.
2. Integration tests use a unique disposable database per run on a replica set. Create indexes explicitly and verify readiness before sending requests. Set a clear test database name guard on teardown. Keep automated cleanup away from Atlas demo data.
3. Run one real cross-collection transaction before the integration suite. Capture the first failure and its context if the Mongo binary, hostname or replica-set election prevents startup. A skipped database suite stays visible in the results.
4. Keep browser acceptance data separate from unit/HTTP fixtures. Seed two independent accounts and a known starting queue so the browser can assert an exact metric change. Capture synthetic screenshots after the end-to-end flow succeeds.
5. At release handoff, run clean install, lint/format checks, unit tests, replica-set API tests, build, and browser tests in CI. Record the local production build and Atlas smoke separately. CI should use an isolated database without Atlas credentials.

## Checkpoint 1 database evidence · December 10

The historical smoke fixture and original results are available at commit `c2df7e1`. Its partial records have been retired. The current suite seeds complete histories through the application's transactional commands.

## Phase 2 runtime results · December 10

Use Node 24.22.0, npm 11.19.1, the committed lockfile and the MongoDB image digest in `compose.yaml`. Run `docker compose up -d --wait`, `npm ci`, `npm test`, `npm run lint` and `npm run format:check`. Supertest uses the real Express application and Mongoose connection. Each run owns a fresh uniquely named database. The test cleanup checks its name before dropping it.

Ten tests passed, zero failed or skipped. In both deterministic races a test-only callback paused the losing HTTP request after its snapshot read. A separately authenticated winner committed. On release, the losing callback read versions 4 and 5 across attempts and returned 409. A separate test induced a duplicate event index failure inside MongoDB, observed HTTP 500, and verified both collections retained the previous revision. The private error stayed out of the response. Both roles also signed in against the standalone process started with `npm start`. The live seeded dashboard showed four active incidents and one resolution after 40 minutes.

## Results ledger

| Phase | Evidence status |
| --- | --- |
| P1 repository and design | Verified December 10, 2026 against design baseline `eb24f55`. Results appear below. |
| P2 backend | See the executed results above. At this checkpoint, browser checks and the frontend build were still ahead. |

**Phase 1 checks executed**

- A Python inspection of the repository found all 10 expected files. All 28 local Markdown link occurrences resolved. All 17 tables had consistent column counts across 8 Markdown files.
- The same inspection checked the 7 rubric percentages against the supplied weights (total 100%), all 13 Phase 1 items, 18 delivery rows, and 10 test IDs. It checked 14 method/path/access combinations, the 5 lifecycle states, the 4 forward edges and the terminal rule against the design.
- Eleven `git check-ignore --no-index` probes confirmed that local environment files, representative build/test outputs and private-key filenames are ignored. The example environment file was trackable with blank secret values. A pattern scan of all 10 files found no matching private-key headers, credential-bearing MongoDB URIs, or common GitHub/OpenAI token formats.
- `git diff --cached --check` passed before the design commit. `git fsck --full` passed afterward. A separate local `git clone --local --no-hardlinks` reproduced the commit and all 10 tracked files byte-for-byte with a clean worktree. The deliverable repository had zero remotes.
- At the original baseline, a timezone-aware date check confirmed the Sunday deadline and 60-minute buffer between the planned submission and cutoff.

These checks validate the planning artifact. The checkpoint fixture verifies database behavior. The later backend and frontend checkpoints cover integrated authorization, writes and dashboard behavior.

For each future run record the date, commit, command, environment, pass/fail/skip counts, relevant fixes, retest evidence and remaining limitations. Before submission, repeat the documented installation as a new reviewer would.

**Clean checkout.** A separate local clone of commit `20bb2cb` had no copied dependencies or environment file. In that clone, `npm ci`, `npm run lint`, `npm run format:check`, `npm test` and `npm audit` all succeeded. Ten tests passed with zero failures and skips. The audit reported zero known vulnerabilities. npm reported install-script policy warnings for argon2 and fsevents. Password hashing and verification worked on the tested Apple Silicon host.


## Frontend checkpoint · December 11, 2026

The backend regression suite covers secure cookies with trusted and untrusted immediate peers, required model fields and terminal invariants, unsupported JSON charsets, unknown query keys, password boundaries and production demo denial. The full suite passed 15/15 against the local replica set.

Playwright launched Chromium against the Vite production build served by Express with an isolated real MongoDB database. Four browser tests exercised both roles, catalog creation, incident creation and assignment, stale-draft review with two authenticated sessions, all forward transitions, recovery evidence after reload, filtered pagination, metrics, logout, expiry and CSRF rotation. The desktop viewport was 1440×1000 and mobile was 390×844. The screenshots in the README are from the seeded browser run. The Vite development proxy was also checked with a live local sign-in.

Initial verification exposed a missing session-store driver dependency and a combined search/filter issue. The driver is explicitly pinned, and applying a filter now carries the current search text. Mobile inspection led to a stacked incident-row layout. Final lint, formatting and production build passed. Vite emitted module-directive warnings for dependencies containing "use client". Chromium coverage is complete for this checkpoint. At this checkpoint, cross-browser checks and hosted verification were pending.

## Full-stack integration checkpoint · December 11, 2026

Verified against the pinned local MongoDB replica set. `npm test` passed 17 tests with zero failures or skips. The additional backend cases forced a response reference failure during create and transition, then checked that neither collection reflected either write. The expiry regression kept a valid cookie and readable session row while moving the application deadline into the past.

`npm run test:browser` passed 8 Chromium tests against Express serving the production build with an isolated MongoDB database. New cases verified account-switch draft disposal, transition note isolation after a stale response, controls during a delayed service save, and browser history plus queue filters. Existing cases covered both roles, report-to-resolution, persisted audit and metrics, logout, and same-account token rotation. Desktop and mobile viewport checks also passed. Browser snapshots now go into Playwright's test output directory.

The Vite preview served both synthetic roles through the restarted Express backend. Verified sign-in, dashboard loading, role-specific catalog access and logout. `npm run lint`, `npm run format:check`, and `npm run build` passed. Vite emitted the existing dependency module-directive notices. Chromium and the local replica set were the runtime scope of this checkpoint.

## UI polish checkpoint · December 11, 2026

On Node 24.22.0 and npm 11.19.1, `npm test` passed 17 backend tests and `npm run test:browser` passed 10 Chromium tests, with zero failures or skips. Playwright ran against Express serving the production build and the local MongoDB replica set with a disposable seeded database. `npm run lint`, `npm run format:check`, `npm run build`, and `git diff --check` passed. Vite emitted the existing dependency module-directive notices.

The browser suite verified both roles, session expiry and recovery, catalog changes, reporting and assignment, every forward status transition, stale edits, timeline persistence and metric updates. It also exercised keyboard drawer navigation and focus return, a delayed and failed queue read followed by retry, filter clearing, and focused validation feedback linked to an invalid input. Representative text pairs for primary actions, navigation, badges and notices measured at least 5.86:1. The input border on white measured 3.18:1 and the focus ring against the workspace background measured 4.03:1.

At baseline, Chromium screenshots showed the clipped sidebar brand at 820 px and crowded mobile header. The refreshed [screenshots](../README.md#screenshots) show the same synthetic fixtures at 1440 px, 820 px and 390 px. To reproduce, build and run `npm run test:browser -- --grep 'dashboard renders'`. Playwright writes the captures to `test-results`.

The detail editor now shares its page's service and assignee lists and uses the confirmed write response as the displayed incident revision. The activity list still refreshes from the API. The browser request check observed one GET each for the service list, assignee list and incident detail across opening and saving the editor. If another session saves a newer revision in the meantime, the version check still triggers a fresh read for conflict review.

Cross-browser and extension release reviews followed in the next checkpoint.

## Release QA · December 11, 2026

Recorded in `747dbac` after review of `175a512`, on macOS arm64, Node 24.22.0, npm 11.19.1, pinned Docker MongoDB replica set, isolated synthetic databases. The [Activity 5 entry](CODEZERO-LOG.md#activity-5--release-security-and-regression-review--december-11-2026-ist) records the extension review. The following results came from independent local checks.

| Area | Finding and evidence |
| --- | --- |
| Authentication and sessions | Fixed invalid deadlines, production reuse of demo sessions, and the skipped Argon2 verification for unknown accounts. Known and unknown emails both invoked verification and returned the same generic 401. Login rotated the session ID. Supplying the original cookie after logout returned 401. Forced session-store writes to fail during bootstrap and login. Both returned an opaque 500 before sending a cookie or success data. |
| Authorization and CSRF | Reviewed session user/role lookup and admin-only catalog mutations. The HTTP suite denied anonymous reads and engineer catalog writes. A disallowed origin with a valid admin token left the catalog unchanged. A pre-login token failed after login. |
| Input and data exposure | Reviewed strict body/query schemas, 32 KiB parser limit, bounded paging, server-built Mongo filters, explicit profile/list projections and React text rendering. HTTP checks covered private field omission and error redaction. Tracked-file checks found only the blank-secret environment template among environment/key/log filenames and no matches for the checked credential patterns. |
| Database consistency | The real MongoDB suite exercised duplicate report submissions, both revision race orders, and transaction rollback on event-insert or response-reference failures. |
| Production configuration | Production now requires a canonical HTTPS origin. The trusted-peer test checked Secure, HttpOnly, SameSite=Lax and Path=/ cookie attributes and production CSP. Untrusted peers received no secure cookie. |
| Supply chain and Vite | Both npm audits reported zero known vulnerabilities. Migrated automatic JSX to Vite 8's Oxc setting. The build retained four dependency notices from React Router and Lucide about `use client`. This bundle runs entirely in the browser. Dependencies and warning visibility were preserved. [Vite migration guide](https://vite.dev/guide/migration.html#javascript-transforms-by-oxc) · [React directive semantics](https://react.dev/reference/rsc/use-client) |

| Executed check | Result |
| --- | --- |
| `npm test` | 19 passed, zero failed or skipped. |
| `npm run test:browser` | All 10 Chromium regressions passed. |
| Targeted Playwright runs | Firefox 159 passed 3/3. WebKit 27.2 passed all three after the corrections below. Scope covered responsive keyboard navigation, queue recovery and accessible validation, and the two-role report-to-resolution journey. |
| `npm run lint`, `npm run format:check`, `npm run build` | All passed. Express served the built client for all browser checks. |
| `npm audit`, `npm audit --omit=dev` | Both passed with zero known vulnerabilities. |

To reproduce the three targeted cases, install the pinned engines with `npx playwright install firefox webkit`. Run `npm run test:browser -- --browser=firefox --grep 'dashboard renders|queue recovers|admin catalog'` and repeat with `--browser=webkit`.

All three WebKit cases initially stopped before the email field rendered. Removing the CSP upgrade directive for HTTP loopback origins restored the local preview. The production header regression passed separately. Two WebKit workflows then passed. The third exposed a platform-specific test assumption. On a minimal macOS WebKit page, Tab moved off the controls while Option-Tab focused the next button. The affected keyboard case passed with Option-Tab and the original focus assertions. ESLint and Prettier passed again on the three files changed during browser verification. It checked the visible outline, drawer focus wrap, Escape and focus return, route focus, and 390/820 px overflow. The validation case checked the focused error and accessible field description. [Apple keyboard shortcuts](https://support.apple.com/guide/safari/keyboard-shortcuts-and-gestures-cpsh003/mac)

Actual Safari and screen-reader use remain unverified. Clean-checkout verification of this release commit and hosted CI remain submission-phase checks.

## Documentation and demonstration verification · December 11, 2026

Rebuilt the client with `npm run build` at application revision `747dbac`. Recorded [the workflow](DEMO.md) in Chromium against Express and an isolated, freshly seeded replica-set database. Sign-in occurred before recording. After resolution and a page reload, the capture checked for six timeline entries and the recovery note. Returning to Overview confirmed four active and two resolved incidents. The temporary database was removed after capture.

The captioned H.264 recording runs for 45.2 seconds. The six existing screenshot captures still match the seeded application. The release test and audit counts above come from their recorded runs.

Package checks resolved 56 repository links and heading anchors across nine Markdown files. The route table matched all 14 Express method/path pairs, and the setup guide covered all eight template environment variables. A documentation scan found no matching credential patterns, private home paths or non-fixture email addresses. The PNG files contained only image data and required PNG structure. The MP4 decoded through its final frame and contained one video stream, standard container tags and an encoder tag.

## Submission rehearsal · December 11, 2026

An independent clone of `489fc1a` started with no dependencies or `.env`. On macOS arm64, Node 24.22.0 and npm 11.19.1, `docker compose up -d --wait` confirmed the pinned MongoDB replica set was healthy. `npm ci`, lint, formatting and the build passed. Both npm advisory checks reported zero known vulnerabilities. npm reported install-script policy notices and Vite reported its four dependency module-directive notices.

`npm test` passed 19 cases and `npm run test:browser` passed all 10 Chromium cases, including the two-role report-to-resolution journey, stale edits, history and metrics. The startup smoke check seeded a disposable database twice through the application's seed function, then verified both role sign-ins through Vite and an engineer sign-in and a nested route through the built Express preview. It used freshly generated local secrets and removed the disposable database afterward.

Gitleaks scanned all 17 existing commits and found no secrets. A separate review checked historical paths, blobs and commit metadata. The README rendered in a local GitHub-flavored Markdown preview. Repository links and anchors resolved, six screenshots decoded, and the 45.2-second captioned demonstration decoded through its final frame.

The [GitHub Actions workflow](../.github/workflows/ci.yml) passed `actionlint`. It uses one Ubuntu job for the locked install, lint, formatting, build, replica-set backend suite and Chromium workflows. Anonymous access and the hosted CI result are verified after publication.
