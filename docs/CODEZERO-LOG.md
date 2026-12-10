# Frigga CodeZero evidence log

**Completed extension activities: 0 of 5.** The installed extension manifest identifies `frigga.code0` version 2.3.0. Prince reports that the extension is authenticated and that its Codex connection was tested. Phase 1 preparation took place in standalone Codex. No development interaction through the extension has been recorded.

## Checkpoint 1 · architecture review · awaiting the candidate

Open this repository in VS Code. Open Frigga CodeZero, select the verified Codex connection, and provide the three named documents as context using the extension's available controls. Submit the draft below through CodeZero. If the extension cannot see a file, attach or paste the relevant section and record that in the entry.

**Proposed prompt, pending submission**

> Review docs/REQUIREMENTS.md, docs/ARCHITECTURE.md, and docs/API.md for IncidentOps, a single-team MERN incident manager. Trace one engineer moving a Monitoring incident to Resolved while a second engineer submits a stale edit. Identify where each operation should commit or fail, what must appear in the timeline and dashboard, and any gap in the proposed schemas or API. Also check the first-login CSRF flow and whether a replica-set test is feasible before December 13 at 10:40 AM IST. Give your three highest-priority findings, cite the relevant sections, and suggest one scope cut if needed. Review only. Leave the files unchanged.

Compare the actual reply with the lifecycle table, the API's conflict contract, and tests T02, T03, T04 and T07. Record which findings you accept or decline and why. Code review, reasoning through an example, and executing a test are different kinds of evidence. Give each its actual description.

## Remaining checkpoints

| Activity | When to use the extension | Material to review and independently verify |
| --- | --- | --- |
| 2. Lifecycle and validation | At the first domain-rule implementation, before building the full incident API | Give CodeZero the transition function and failing or edge-case examples. Verify the final decision with the transition matrix and note/assignment unit tests. |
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

There are no completed entries yet. The five proposed activities become evidence only after their corresponding interactions occur.
