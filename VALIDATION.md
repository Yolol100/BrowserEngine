# Migration validation — 2026-12-14

Status: **OFFLINE_PASS; LIVE_ACCEPTANCE_NOT_RUN; NOT_RELEASED**.

Tested source commit: `c44d0f0202bf76f32109cff506f7fa2f80277935`. The tested source files were fetched from the exact GitHub commit and verified against their Git blob hashes in a newly created isolated Linux development workspace. Node.js v24.24.0. The test command was `npm test`; syntax checks for the fixture and MCP transport also passed.

| Scope | Result |
| --- | --- |
| Controller, document identity, ownership, ordered actions, STOP, no replay, exact-session cleanup and exclusive lease | 16/16 offline tests PASS |
| Actual stdio exchange with a disposable simulated MCP server; handshake, schema, version, structured reply, timeout, STOP and transport close | 6/6 offline tests PASS |
| Browse source pin | Git submodule at `5f5735d8af47f27aa7b5a32d40840c659ce8c0d1`, confirmed in repository tree |
| Actual Browse runtime, extension pairing and Chrome interaction | NOT_RUN; no Browse executable in isolated test workspace; Windows device offline through the authorized maintenance connection |
| Real user-tab preservation and physical group/tab removal | NOT_RUN; relay absence is not proof of physical browser cleanup |
| Local legacy software inventory/archive | NOT_RUN; Windows device unavailable |
| Production activation or default-branch replacement | NOT_RUN; preserve existing routes until live acceptance |

No dependency installation, browser pairing, new network listener outside the isolated fixture design, paid execution, production change, or access to personal Chrome content was performed. The prior GitHub tree is preserved at `archive/pre-browse-20261214` (`accd20404ab9e7af891f65517605b78291ad94b1`).

The next real acceptance must use a reviewed pinned Browse build and explicitly approved disposable Chrome profile, verify actual native consent and task ownership, run the synthetic fixture, independently observe browser-side cleanup and preserve personal tabs. Only then assess the daily profile, ChatGPT transport and retirement of legacy implementations. No automatic promotion from offline tests.
