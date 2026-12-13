# BrowserEngine 0.2.1 — consolidation validation

Status (2026-12-14): **OFFLINE_PASS; LIVE_ACCEPTANCE_NOT_RUN; NOT_RELEASED**.

Tested source commit: `b662fe61c50b2268e172d28d833441d59f802d3b`. Node.js v24.24.0 in an isolated Linux workspace. Source files transferred from the exact GitHub revision with verified Git blob hashes. Final command: `npm test`, exit 0, **32 passed, 0 failed, 0 skipped**. Syntax checks of the runtime entry point and transport also passed.

| Verification | Result |
|---|---|
| Controller: identity, ownership, ordered action/readback, exact-session cleanup, STOP, exclusive lease, build/update/endpoint/protocol preflight | 20/20 PASS, simulated provider |
| MCP transport: real child-process stdio with disposable mock, handshake, schema, version, malformed/oversized/mismatched frames, timeout poisoning, STOP and settled missing executable | 10/10 PASS |
| Actual CLI preflight: invalid local config and non-executable local fixture, no browser dispatch and no retained pending lock | 2/2 PASS |
| Duplicate status calls | 43 to 26 total MCP calls for the same seven-action simulated workflow, verified by the regression test (39.5% fewer calls; not a live latency benchmark) |
| Browse pin | Git submodule `5f5735d8af47f27aa7b5a32d40840c659ce8c0d1`; one browser motor, no other installed browser bridge |
| Actual Browse binary/build, Chrome pairing and runtime interaction | NOT_RUN |
| Physical tab/group removal, personal-tab preservation, actual Windows behavior, normal ChatGPT transport | NOT_RUN |
| Local legacy archive and default-branch replacement | NOT_RUN |

## Resolved defects

The pinned Browse implementation returns both session and target inventories in one status response; the wrapper now uses that response for both checks. It requires the exact reviewed relay build, unchanged relay instance, local endpoint, compatible protocol and reported effective update mode off. The owner still has to control the actual dedicated relay's update configuration; the wrapper does not change global settings.

Protocol errors, timeouts and ambiguous results poison the local transport. The final regression verifies that subsequent operations are refused rather than repeated. A real isolated CLI preflight exposed an unnecessary retained pending lock when launching an executable was denied (EACCES). The corrected code clears only its own record after verified no-dispatch startup settlement and server shutdown. Unknown browser outcomes still preserve recovery state. Both CLI cases are retained as permanent regression tests.

## Repository and retirement

The exact original BrowserEngine canary commit remains at `archive/pre-browse-20261214` (`accd20404ab9e7af891f65517605b78291ad94b1`). The new branch contains the pinned Browse source reference, one controller, one stdio transport, exclusive task lease, local fixture runner, tests and upstream license notices. BrowserMCP is a lifecycle design reference, not a second installed motor; the Universal Agent Browser Bridge lease concept is adapted. Old R56/R57 principles are included without their runtime dependency.

The MSI was offline through the authorized maintenance connection. No Browse binary was available in the isolated test environment; its executable policy was respected. No package installation, live profile connection, production change, credential access or deletion of old local code was performed. The old main branch is retained until successful real acceptance; no automatic promotion from offline tests. Other repositories and active R9/desktop routes are outside this candidate's retirement scope.

For final acceptance: use the existing authorized local connection and explicitly approved dedicated QA browser, verify the reviewed pinned Browse build, exercise the real fixture and independently observe actual tab/group removal and user-tab preservation, then evaluate normal Chrome and the ChatGPT connection. Retire old implementations only after equivalent live behavior is demonstrated.
