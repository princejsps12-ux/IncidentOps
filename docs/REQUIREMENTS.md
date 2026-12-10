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

## Phase 2 evidence

R01–R09 and R11–R14 have backend implementation in `server/src` and automated evidence in `server/test/backend.test.js`. The tests cover persisted authentication and roles, service writes, history, both write races, idempotency conflicts, query parameters, metrics and seed reruns. R01 and R10 still need the browser UI. R12 and R15 have local dependency and quality checks. CI, browser tests, release evidence and public delivery remain pending. The matrix below preserves Phase 1 design status.

## Frontend checkpoint evidence

R01–R11 now have a working browser interface. The [browser suite](../e2e/workspace.spec.js) verifies the report-to-resolution journey and checks the dashboard against seeded MongoDB records. R12–R15 have local regression, build and lint evidence in the [test ledger](TESTING.md). R16 remains at two genuine extension activities. The three reserved activities, release CI and public repository handoff remain open.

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

The test IDs refer to [the test catalog](TESTING.md). P2–P5 refer to the [roadmap](ROADMAP.md). **Designed** means the behavior is specified. Runtime evidence is pending. **Prepared** means a local planning artifact exists. **Pending** means evidence requires a later action.

| ID | Requirement | Acceptance and planned evidence | Target | Phase 1 state |
| --- | --- | --- | --- | --- |
| R01 | MERN, Vite, React Router, module boundaries | A browser route persists a record in MongoDB through Express/Mongoose and reads it after refresh. npm clean install and build pass on Node 24. T01, T08, T09. | P2–P4 | Designed |
| R02 | Authentication and authorization | Both seeded roles sign in and out. Protected reads reject anonymous requests and restricted writes reject engineers. T02, T05. | P2 | Designed |
| R03 | Service management | Admin creates and edits a uniquely keyed service. An engineer can select it on a report. Stale admin edits conflict. T05, T08. | P2–P4 | Designed |
| R04 | Create, edit and assign incidents | Validate service, reporter and assignee references. Edit and reassign persist correctly. Repeated submissions preserve one report. T03, T04, T08. | P3–P4 | Designed |
| R05 | Four severity levels | Critical, High, Medium and Low survive round trip through database, API and UI. Sort priority places Critical first. T06, T08. | P3–P4 | Designed |
| R06 | Five-state lifecycle and validation | Test every source/target pair, required notes and ownership rules. A successful resolution stamps a single server time. T03, T04. | P3 | Designed |
| R07 | Timeline and audit | Creation, assignment, edits and transitions record actor, time and change. Failed and stale writes append zero events. T04, T08. | P3–P4 | Designed |
| R08 | Search, filter, sort and paginate | Combine word search and filters. Return stable page boundaries on fixed data with deterministic ties. T06. | P3–P4 | Designed |
| R09 | Dashboard and resolution metrics | Verify counts and mean report-to-resolution time against a known fixture, including zero resolved incidents. T07, T08. | P3–P4 | Designed |
| R10 | Accessible, responsive UI and feedback | Complete main flow by keyboard at desktop and narrow widths. Show loading, empty, error, conflict and success states. T08. | P4 | Designed |
| R11 | Synthetic demonstration data | Seed role accounts, services, incidents across all statuses and severities, assignments and event histories. A rerun preserves counts and existing work. T09. | P2–P4 | Designed |
| R12 | Security and errors | Hashed passwords, private environment, sign-in throttling, headers, origin and CSRF checks, field allowlists, safe error envelopes and secret review. T01, T02, T05, T10. | P2–P5 | Designed |
| R13 | MongoDB design and verification | Inspect actual indexes, verify persistence across restart, role references, event rollback, and replica-set access with synthetic data. T04, T09. | P2–P5 | Designed |
| R14 | Unit, API and end-to-end testing | Exercise domain invariants, HTTP with a real transaction-capable database, and browser workflows. Record executed commands and limitations. T02–T09. | P2–P5 | Designed |
| R15 | Engineering quality and supply chain | Pin compatible dependencies in one lockfile. Verify lint, formatting, production build, audits and GitHub Actions once a verified remote exists. T01, T10. | P2–P5 | Designed |
| R16 | Mandatory CodeZero evidence | Log five distinct actual extension sessions with task, prompt, contribution, changed files, verification, checks and outcome. [Evidence log](CODEZERO-LOG.md). | P1–P5 | Activities 1–2 verified · 2/5 |
| R17 | Local repo, public GitHub repo and documentation | Local design baseline exists. Before submission verify public URL, meaningful history, clean-clone setup, screenshots/demo and documented limitations. T10. | P1, P5 | Prepared locally · public delivery pending |
| R18 | Independent understanding | Candidate walks through one resolution request and explains a rejected stale edit, their judgment on an actual AI suggestion, and the metric denominator using evidence. | P1, P5 | Prompts prepared · walkthrough pending |

## Phase 1 deliverables

| Brief item | Reviewable output |
| --- | --- |
| 1. Inspect environment | [Observed tools and access](TESTING.md) |
| 2. Local project and Git | Dedicated IncidentOps repository on branch `main`, [environment template](../.env.example) and ignore rules |
| 3. Analyze assessment | Source boundary, seven rubric weights and evidence above |
| 4. Finalize scope | Minimum release and optional enhancements above |
| 5. Design architecture | [Request path, boundaries and decisions](ARCHITECTURE.md) |
| 6. Design database | [Collections, references, indexes and write consistency](ARCHITECTURE.md) |
| 7. Define REST and roles | [Route-by-route contract](API.md) |
| 8. Define lifecycle and workflows | [State and assignment rules](ARCHITECTURE.md) and [demonstration journey](../README.md) |
| 9. Design testing | [Test catalog and evidence plan](TESTING.md) |
| 10. Establish persistent documentation | [Engineering agreement](../AGENTS.md) and [project README](../README.md) |
| 11. Establish deadline roadmap | [Dated phase gates and submission buffer](ROADMAP.md) |
| 12. Identify genuine CodeZero activity | [Actual architecture review and evidence template](CODEZERO-LOG.md) |
| 13. Map assessment to evidence | Delivery matrix R01–R18 above |
