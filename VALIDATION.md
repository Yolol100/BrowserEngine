# BrowserEngine 0.2.2 — Windows validation

Status: **WINDOWS_OFFLINE_PASS; LIVE_BROWSER_NOT_RUN; NOT_RELEASED**.

- Source commit tested: `554cbd872d9219b39d980098b11fce54ce2547d8`. Node.js v24.22.3 on Windows. The exact candidate was cloned with the upstream Browse submodule checked out at `5f5735d8af47f27aa7b5a32d40840c659ce8c0d1`. The first Windows run of 0.2.1 revealed 31 passed and one failed CLI preflight. A separate harmless invalid-executable probe established that native Windows Node spawn throws synchronously with code UNKNOWN and syscall spawn.
- Corrected 0.2.2: the actual Node spawn API's synchronous OS rejection is handled as a settled no-dispatch startup failure; injected transport errors do not prove no child exists. The existing unknown-browser-outcome preservation is unchanged.
- Final Windows run: `npm test` exit 0, **33 passed, 0 failed, 0 skipped**, clean Git working tree. The suite duration was 2106.1582 ms. This is offline controller/transport/CLI evidence, not actual Browse browser performance.
- The local direct Desktop Commander connection successfully performed the Git checkout, source update and test execution. No browser profile, pairing, credentials, R9, installed extension, old local source or production service was changed.
- Runtime readiness: Browse executable and Bun not found on the Windows PATH. The official upstream release v0.4.0 tag resolves to `9f66c2429fec2f9b2b7ccc6186b816934db5d6de`, not the pinned development commit. Do not substitute a release binary merely because its version label matches. A reviewed matching build and a separately approved dedicated QA browser/pairing remain necessary. Actual browser operation, daily profile acceptance, legacy local retirement and main-branch replacement remain NOT_RUN.

The following 0.2.1 evidence is historical; it is not a Linux re-test of 0.2.2.

---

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
