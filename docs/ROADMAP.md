# Release handoff

The MERN workflow, polished interface and release QA were recorded at `747dbac`. Five Frigga CodeZero activities are complete. The repository includes a [reviewer walkthrough](DEMO.md), [QA ledger](TESTING.md) and [assessment matrix](REQUIREMENTS.md).

The candidate's working submission target is **December 12, 2026 at 6:00 PM IST**. The supplied deadline is **December 13, 2026 at 10:40 AM IST**, leaving 16 hours and 40 minutes between target and cutoff.

| Remaining step | Evidence to retain |
| --- | --- |
| Rehearse from a fresh checkout of the final commit | Follow the README with newly generated local secrets and the pinned replica set. Verify the clean install, seed, both roles, tests and built client. The earlier clone check covered backend commit `20bb2cb`. |
| Prepare the candidate handoff | Review complete Git history and artifacts for release, rehearse the demo and reconcile any instructions on the original submission form. Explain one concurrency decision and one CodeZero finding in the candidate's own words. |
| Publish and submit after candidate authorization | Verify the public revision, anonymous access to the README and media, hosted CI results and submission confirmation. |
| If hosting is chosen | Provision eligible non-demo accounts and validate HTTPS, proxy configuration and database access in the actual environment. Atlas is optional. |

The release baseline uses a local Docker replica set. Actual Safari and assistive-technology use remain open follow-up checks. [Release QA scope](TESTING.md#release-qa--december-11-2026)
