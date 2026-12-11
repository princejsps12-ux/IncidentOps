# Scope and assessment traceability

**Employer clarification.** The candidate confirmed the original employer email requires MongoDB. Atlas is an optional deployment choice. The local replica set satisfies the database technology requirement.

**Source and status.** The December 10 candidate brief supplies the assessment deliverables, rubric, deadline, and proposed IncidentOps features. A separate employer-issued assessment sheet was not included with the brief. The rubric below is transcribed from the supplied requirements. The feature choices and acceptance criteria are project decisions. Reconcile any additional instructions on the original submission form before handoff.

## Minimum viable release

One engineering team shares a queue. An administrator maintains a small service catalog. Either role can report and triage incidents, assign an engineer, and record each forward step to resolution. A reviewer can reproduce the journey with synthetic data, read the actor and change at each revision, find incidents in a paged queue, and verify the dashboard against known durations. Every screen and endpoint must support this demonstration on a fresh setup.

| Optional enhancement | Condition for reconsidering it |
| --- | --- |
| Reopening incidents, backward transitions, or richer investigation notes | Agree how repeat recovery windows affect the timeline and resolution metric. |
| Service archiving and account administration UI | Define treatment of historical references, active assignments and new reports. Seeded accounts and editable catalog entries cover the MVP. |
| Trend charts, date filters, exports and saved views | First demonstrate correct all-time counts and durations, including an empty database. |
| Live refresh, outbound integrations, attachments, and notifications | Revisit after submission. The MVP records incidents manually and refreshes after confirmed writes. |

## Assessment rubric

| Evaluation criterion | Weight | Evidence to present for evaluation |
| --- | ---: | --- |
| Technical skills and implementation | 25% | Runnable MERN workspaces, MongoDB-backed workflow, authenticated HTTP calls, indexed queries, atomic event history. |
| Code quality and maintainability | 20% | Small routes and domain functions, shared client request handling, named constraints, lint/format checks, reviewed commits and clean setup. |
| Problem-solving abilities | 15% | Demonstrate stale edits, duplicate report handling, failed event rollback, empty metrics and the corresponding design decisions. |
| AI tool usage | 15% | Five genuine Frigga CodeZero entries with actual prompts, candidate judgment and independent evidence. |
| Application functionality and testing | 10% | Reproducible seed, API integration with MongoDB, browser journey, unit evidence, responsive and accessible states. |
| GitHub repository and documentation | 10% | Verified public repository at submission, clear README, setup, screenshots or demo, design, test results and known limitations. |
| Independent understanding | 5% | Candidate can trace a request and explain concurrency, permissions, counts, trade-offs and one independently verified AI contribution. |

## Delivery matrix

The test IDs refer to the original [test catalog](TESTING.md#test-catalog). The December 11 local QA ledger and December 12 [hosted verification](ROADMAP.md#hosted-verification--december-12-2026) record the environments for each result.

| ID | Requirement | Evidence or outstanding work |
| --- | --- | --- |
| R01 | MERN workspaces and routing | The built React app runs on Express against MongoDB. The demo reloads a persisted report. T01, T08. |
| R02 | Authentication and authorization | HTTP and browser checks cover both roles, logout, expiry and engineer denial on catalog writes. T02, T05. |
| R03 | Service management | The catalog API enforces a unique key and a conditional versioned update. Browser coverage includes admin creation and editing. T05, T08. |
| R04 | Report, edit and assign | Local browser checks and a hosted reviewer session verified unassigned creation followed by engineer assignment. HTTP tests cover identical retries and conflicting reuse. T03, T04, T08. |
| R05 | Four severity levels | The seed includes Critical, High, Medium and Low. The API maps severity to rank for Critical-first ordering. T06. |
| R06 | Lifecycle | Unit checks exercise all 25 state pairs. The local browser journey and hosted reviewer check exercised all four forward transitions. T03, T08. |
| R07 | Audit history | Transaction tests check a single winning event and rollback. The recording reloads six persisted events. The hosted check verified the reviewer on each revision and the recovery note after reload. T04, T08. |
| R08 | Queue | Browser and API checks cover word search, combined filters, paging and navigation history. T06, T08. |
| R09 | Dashboard | The seed regression checks exact status and active-severity buckets and the 40-minute mean. The hosted check matched counts, severity buckets and mean duration to the recovery timestamps. T07, T08. |
| R10 | Responsive and accessible UI | Keyboard navigation, focus, errors and narrow layouts have browser evidence. Screen-reader use remains unverified. T08. |
| R11 | Synthetic data | The repeatable seed provisions both roles, two services and all five states through the domain commands. T09. |
| R12 | Security | Session, origin, CSRF, validation, cookie and production configuration checks appear in the release ledger. T01, T02, T05, T10. |
| R13 | MongoDB | Replica-set integration covers document persistence, reads of joined records, race retries and rollback. The deployed app persisted the hosted incident and its audit trail in Atlas M0. T04, T09. |
| R14 | Automated tests | Release QA recorded 19 backend, 10 Chromium, 3 Firefox and 3 WebKit passing cases. T02–T09. |
| R15 | Engineering quality | Local lint, format, build and both dependency audits passed during release QA. The December 11 clean checkout passed at `489fc1a`. Hosted CI passed on the deployed application baseline `b845282`. T01, T10. |
| R16 | CodeZero | The [evidence log](CODEZERO-LOG.md) records all five extension reviews. Standalone Codex assisted development and testing. Claude assisted deployment. |
| R17 | Repository and documentation | The [public repository](https://github.com/princejsps12-ux/IncidentOps) includes setup, screenshots, design and the [recorded demo](DEMO.md). The reviewer app is live on Render. T10. |
| R18 | Independent understanding | The [walkthrough](DEMO.md) traces resolution and explains the losing edit. Candidate presentation and submission remain open. |
