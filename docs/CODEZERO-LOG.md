# Frigga CodeZero evidence log

**Completed extension activities: 2 of 5.**

## Activity 1 · architecture review · December 10, 2026, approximately 3:41–3:43 PM IST

The signed-in Frigga CodeZero VS Code extension (`frigga.code0` 2.3.0) opened the chat **IncidentOps concurrency and design review** with IncidentOps as its working folder. The provider selector showed **Codex**, default model **GPT-6.2-Sol**, and the permission indicator read “asks first”. Workspace trust was granted to the IncidentOps checkout only. The extension completed its read-only review against baseline `fdf21e5`.

**Actual prompt submitted**

> Review docs/REQUIREMENTS.md, docs/ARCHITECTURE.md, and docs/API.md for IncidentOps, a single-team MERN incident manager. Trace one engineer moving a Monitoring incident to Resolved while a second engineer submits a stale edit. Identify where each operation should commit or fail, what must appear in the timeline and dashboard, and any gap in the proposed schemas or API. Also check the first-login CSRF flow and whether a replica-set test is feasible before December 13 at 10:40 AM IST. Give your three highest-priority findings, cite the relevant sections, and suggest one scope cut if needed. Review only. Leave the files unchanged.

| CodeZero contribution | Independent check and disposition |
| --- | --- |
| Require consistent terminal timestamps and a recovery event, including for seeded records. Give stale revisions precedence over the terminal-state error. | R06–R09 require history and reproducible metrics. The baseline lifecycle required a note, but the collection definitions allowed a null timestamp and optional note without specifying the seed invariant. Accepted. Updated ARCHITECTURE, API and tests T04/T09. |
| Explicitly set the anonymous session cookie before login, then test the old and new tokens on the first authenticated write. | Compared the two auth routes with R02/R12 and T02. The baseline specified a token in JSON and cookie rotation at login but left the first cookie implicit. Accepted. Updated the HTTP contract and T02. This was a contract inspection. The HTTP test awaits implementation. |
| Prove a two-collection commit and abort early, using a disposable replica set. CodeZero suggested MongoMemoryReplSet or a dedicated test URI. | Verified that the Docker daemon was reachable with permission. Used an isolated Docker replica set and independently ran the fixture in TESTING. This removes the local binary download from the critical path. Atlas and application integration remain separate checks. |
| Keep a count table, mean and sample size, deferring trend charts if needed. | Confirmed R09 requires the metrics and the optional-scope table already defers trends. Retained that scope and the stale-write and rollback tests. |

**Executed checks and outcome.** CodeZero reported a document review and tool availability checks. The independent verification used `git status --short --branch` to check the review left the baseline clean, `docker version` to confirm daemon access, and `mongosh` for the replica-set test. An initial shell assertion helper was unavailable after initiation. A separate hello command confirmed the primary. All three fixture checks passed, and the disposable container was stopped. The [test ledger](TESTING.md) preserves commands, results and limitations. The checkpoint commit contains the resulting docs and fixture. The December 12 target was requested by the candidate.

## Activity 2 · lifecycle implementation and concurrency · December 10, 2026, 8:09 PM IST

Submitted through Frigga CodeZero 2.3.0 in the IncidentOps VS Code window with provider Codex, default GPT-6.2-Sol, in the existing design review chat.

> Checkpoint 2: review server/src/lifecycle.js for invalid boundary inputs and error precedence. Recommend a deterministic HTTP integration test for both winning orders and actual MongoDB transaction callback retries. Review only, do not edit files.

CodeZero probed the initial helper. It identified an unknown source state wrapping around to Open, a missing target after Resolved, unsafe note types, invalid resolution times, and the need to distinguish malformed inputs from stale versions. It suggested explicit forward edges and a bounded barrier after a transaction snapshot read, with the losing callback's second revision observed directly.

Accepted the explicit edge map and time guards in `server/src/lifecycle.js`. Strict request validation in `inputs.js` precedes transactional revision checks in `incidents.js`. Verification in `server/test/backend.test.js` exercises all 25 state pairs, corrupt state and malformed inputs, rollback, and both winning orders. A real database write conflict caused the driver to repeat the callback, producing reads of revisions 4 then 5 and a single winner event. The independently executed `npm test` run passed all ten tests. The extension reviewed the helper before the HTTP implementation existed. Runtime evidence comes from the later independent tests.

## Remaining checkpoints

| Activity | When to use the extension | Material to review and independently verify |
| --- | --- | --- |
| 3. API and MongoDB | After the first transactional write path exists | Ask CodeZero to review a real create/edit/event path and its indexes. Exercise rollback, duplicate report and concurrent stale writes on a replica set. |
| 4. Frontend integration | When the React flow can call the API | Give CodeZero a reproducible UI behavior or a concrete integration review, such as stale-draft recovery or session expiry. Re-run the browser flow and record the result. |
| 5. Testing and defects | Before the release candidate | Share an actual failing check, coverage gap or concrete untested boundary. Review its contribution, add or refine the relevant test, and run it. |

## Record each completed interaction

Append one entry per real session. Use dates and times in IST. If a prompt or screenshot contains a secret, redact it and label the redaction. Keep evidence safe for the eventual public repository.

```text
Activity number, date/time and task
Extension ID/version and selected connection
Actual prompt submitted (verbatim, mark any redactions)
What CodeZero actually returned or contributed
Candidate decision and reasoning, including any rejected advice
Files affected and commit reference, or design-only outcome
Independent verification performed
Commands/checks actually executed and their observed results
Final outcome and any remaining issue
```
