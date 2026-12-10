# Implementation roadmap

All times below are in **India Standard Time (UTC+05:30)**. The submission deadline supplied by the candidate is **Sunday, December 13, 2026 at 10:40 AM IST**. The working target for submission is 9:40 AM that day. These are proposed work windows.

| Phase and window | Work and CodeZero checkpoint | Exit evidence |
| --- | --- | --- |
| **P1 · Thu Dec 10, review by 6:00 PM** | Establish the local Git baseline and design documents. Pause for Prince to run CodeZero activity 1 through VS Code, compare its findings with the design, and review scope. | Local design checks, actual architecture feedback when available, candidate decision before implementation. |
| **P2 · Thu Dec 10 evening to Fri Dec 11, noon** | Configure private Atlas access and a disposable replica set. Create npm workspaces, validated config, sessions, roles, services, base seed, lint and CI definition. Prove a transaction on the intended DB early. | Clean install, DB ping and transaction smoke, indexes, two working sign-ins, engineer denied service writes, unit/API checks. |
| **P3 · Fri Dec 11, noon to 9:00 PM** | Implement incident domain rules with CodeZero activity 2. Build the incident API, event writes, queue and summary. Use CodeZero activity 3 to review the actual Mongo path. | Lifecycle matrix, rollback and concurrent-write integration checks, queue fixture and metric calculations pass. |
| **P4 · Sat Dec 12, 9:00 AM to 5:00 PM** | Integrate React login, services, queue, detail and dashboard. Finish realistic seed data. Use CodeZero activity 4 on an actual integration issue or review. | Admin and engineer demo journeys run in a browser, including stale/empty/error states. Capture synthetic screenshots after verification. |
| **P5 · Sat Dec 12, 5:00 PM to Sun Dec 13, 9:00 AM** | Use CodeZero activity 5 on a specific test or defect. Freeze features, fix regressions, run build, audits, E2E, and a clean setup. Finish README, screenshots/demo, limitations and all evidence entries. Reserve Sunday morning for final checks. | Repeatable clean-checkout run, recorded audit disposition, verified seed and Atlas smoke, candidate walkthrough, reviewed files and history. |
| **Submission · Sun Dec 13, 9:00–9:40 AM** | Following candidate authorization, publish the verified repository, check CI and anonymous reviewer access, then complete the actual submission process. | Public URL verified, documentation and media open, final revision identified, submission confirmation retained. |
| **Buffer · Sun Dec 13, 9:40–10:40 AM** | Reserve for a failed submission, CI rerun or access correction. | Confirmation before the supplied deadline. |

## Dependencies and fallback decisions

- **Atlas access.** Configure the account and network access at the start of P2. A local or CI replica set can support independent API work while access is pending. Atlas acceptance stays open until a real Atlas write and read succeed.
- **Replicated test database.** The shell has no standalone MongoDB tools and could not reach a Docker daemon. In P2 try a disposable single-node replica set using a compatible MongoDB binary with a test harness such as MongoMemoryReplSet. Cache that binary for CI. A dedicated test replica set URI is the fallback. Exercise a transaction before building the full write path.
- **Deadline pressure.** Freeze optional features. Preserve the complete report-to-resolution workflow, recorded evidence, critical tests, and clean setup. A simple count table satisfies the dashboard requirement and keeps charts off the critical path.
- **Extension evidence.** Schedule the five real interactions at the decisions they influence. If the extension is unavailable, keep the entry pending, record the blocker, and resume at the checkpoint when it works.

## Candidate walkthrough

Explain where an engineer's role is checked, why two edits from the same revision produce a single winning event, and how resolved incidents enter the mean. Demonstrate one failure or conflict as well as the happy path. Use the real CodeZero log to explain one suggestion accepted, amended or declined and how its effect was checked.
