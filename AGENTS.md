# IncidentOps engineering agreement

## Current checkpoint

The frontend checkpoint includes local React, Express and MongoDB integration. Stop after initial functional and viewport verification. Three CodeZero sessions remain reserved for integration and release QA. Use the installed Frigga CodeZero VS Code extension (`frigga.code0`) for the five development activities in [the evidence log](docs/CODEZERO-LOG.md). A standalone Codex session can prepare questions and verify results. Only an interaction through the extension counts as CodeZero evidence. Claude Code is excluded from application development.

## Implementation rules

- Use MongoDB (local replica set for development and tests, optional Atlas for hosting), Mongoose, Node.js, Express, React, React Router, and Vite. Keep client and server in separate npm workspaces. Prefer plain JavaScript modules and a single lockfile. Check package engines, maintenance status, and security advisories when selecting versions.
- Implement the [scope](docs/REQUIREMENTS.md) in vertical slices. A slice includes a user action, its authorization and validation, a persisted result or explicit error, and the corresponding [test](docs/TESTING.md). Defer optional work if the submission buffer is at risk.
- Enforce roles, request allowlists, lifecycle rules, revision checks, audit writes, and timestamps on the server. Every incident mutation must have one attributable event in the same committed transaction. Preserve public response shapes used by the React client.
- Use synthetic data and isolated test databases. Keep secrets in the local environment. Keep URIs, cookies, passwords, tokens, personal information, and raw request bodies out of logs, screenshots, commits, and examples. Review staged files before each meaningful commit.
- Use npm scripts for lint, format checks, test suites, and the production build once those scripts exist. Record commands, environment, results, and remaining gaps. Record limitations plainly. Keep the API, matrix, README, and tests aligned when behavior changes.
- At each designated CodeZero checkpoint, take the prompt to the extension, capture its actual contribution, independently evaluate it, and record the outcome. Distinguish a proposal, a design decision, and a passing runtime check.
- Keep Git history local during planning. Before public submission, verify the complete history and artifacts, clean-checkout instructions, tests, build, and evidence. Publication and deployment require the candidate's authorization for the relevant phase.

## Review handoff

At phase boundaries report completed work, checks actually run, risks, and the next action. Keep enough evidence for Prince to reproduce the result and explain one concrete trade-off in his own words. The submission deadline is **December 13, 2026 at 10:40 AM IST**.
