# BrowserEngine 0.3.0 — native Windows acceptance, 2026-12-14

Status: **PASS_NATIVE_ISOLATED_BROWSER; DAILY_CHROME_NOT_RELEASED**.

Tested controller source commit: `f35383565f34628bf8c882143b33bb31c458a80f`. The pinned upstream source is `5f5735d8af47f27aa7b5a32d40840c659ce8c0d1`. Official successful [Release run 49157355050](https://github.com/anomalyco/browse/actions/runs/49157355050) supplied the Windows Rust executable and matching extension. Both official GitHub artifact ZIP digests were checked; the inner extension ZIP matched its SHA256SUMS and the executable matched the independently downloaded artifact. See upstream.lock.json. Actual executable version 0.4.1-dev.379, build 2026-12-13T20:05:48.000Z; unsigned (no signing-policy bypass). No Bun or compiler installation needed.

## Evidence

| Scope | Result |
|---|---|
| Native MCP handshake and tool list, fresh local relay, no browser | PASS; protocol 2025-06-18, 26 plain tools, no legacy session_new |
| Regression suite on MSI, Node v24.22.3 | 32 PASS / 0 FAIL / 0 SKIP; exit 0 |
| Actual native pairing in disposable Chromium | PASS; official one-time pairing link, no existing browser state or persistent pairing material |
| Explicit per-task grouping in disposable profile | PASS |
| Navigate / snapshot / move / type / click / scroll | Six verified actions, actual native Browse provider |
| Trusted wheel witness | true |
| Physical agent tab and group opened/closed | independently verified through Chromium extension API |
| Background opening and untouched synthetic sentinel tab | preserved and active |
| Exact task tab absent from relay and browser; group removed | PASS |
| Native MCP child, pairing process, relay, test browser and fixture server closed; temporary profile/state removed | PASS |

Final receipt was produced on MSI by the local standalone QA runner with the exact controller commit above, process exit 0 (16.48 seconds for the combined fetch/test/browser command; not a latency benchmark). The native fixture made 46 guarded MCP calls. The first actual trial exposed upstream default shared grouping, and the next exposed a busy/title check taken too early during creation. The final trial used the official settings UI for one group per task only in the disposable profile, checked the native physical title including its marker, verified identity again after creation settled, and recorded only actions with real witnesses. Both failed trials closed their own temporary browsers/processes and removed their synthetic state; no uncertain action was replayed inside a task.

The reproducible standalone harness is stored at test/native-browser-qa.mjs (relocated from the executed local .runtime harness with an explicit scope-confirmation argument). It uses existing Playwright only to launch the disposable Chromium QA profile, perform native pairing/QA settings UI and independently witness Chrome tab/group state; **all task browser actions run through the single native Browse engine**. Playwright is not a second runtime controller. The ordinary Chrome profile, active R9 route and production were not modified. No local legacy code was retired; earlier normal-profile recovery and explicit profile permission remain required. The previous GitHub canary and TypeScript adapter are preserved on archive/pre-browse-20261214 and archive/typescript-adapter-0.2.2-20261214. The original main branch stays unchanged until actual daily-profile acceptance.

No general ChatGPT-to-daily-Chrome integration or long-running service is released by this isolated test.

## Additional actual CLI acceptance — ten-step review, 2026-12-14

Status: **PASS_NATIVE_CLI_ISOLATED**. Reviewed source commit `b592b6d2e8224089dd98516550eba8c6c3c2e41b` was identical to the clean MSI checkout and its native executable matched the pinned SHA-256. Existing isolated proof was retained; the additional acceptance exercised the actual published `src/fixture.mjs` entry point, not a direct controller call. The new standalone harness replaces the earlier duplicate direct-controller fixture setup at `test/native-browser-qa.mjs` (the prior harness remains in Git history).

| New end-to-end check | Result |
|---|---|
| Synthetic private STOP refusal | PASS |
| Existing synthetic pending record preserved; refusal before dispatch | PASS |
| Actual fixture CLI with pinned runtime, official pairing and dedicated profile | PASS; exit 0 |
| Six action witnesses and native trusted wheel witness | PASS |
| Pending record observed with dispatched task, then cleared | PASS |
| Physical task group created, task tab in background, sentinel preserved, group and tab removed | PASS |
| CLI, MCP, relay, pairing process and disposable browser closed; temporary profile removed | PASS |

MSI process 2124 completed with exit code 0; total additional harness runtime 12.46 s, not a browser latency benchmark. Runtime controller and binary were unchanged; 32 prior regression results remain valid for that source. No daily Chrome profile was connected or inspected, no existing lock was altered, no R9 or production change, no local legacy retirement or main-branch promotion. Actual daily use and a general guarded ChatGPT task connection remain outside this fixture's demonstrated scope. Earlier normal-profile recovery and authorization still need reconciliation before daily-profile acceptance.

## Development quality cycle (steps 6–9) — 2026-12-14

Candidate source commit: `7ace548f492eb38fec2baaf0c287a59e596554f7`. The native fixture now binds the live local version response to Browse's non-secret relay.json in the exact configured QA home (port, configured port, PID, instance ID and presence of the start timestamp). Missing, malformed, oversized or inconsistent state is refused before MCP startup. Existing pending records receive an explicit refusal and remain intact. Two actual CLI preflight tests cover invalid configuration and an incorrect binary hash, without starting a browser or creating a pending task. This is a local consistency check, not a new trust boundary against a compromised local OS.

Exact GitHub source blobs were verified in a fresh isolated NovaCloud Linux workspace (Node v24.24.0). Syntax check and `npm test` passed: **45 tests, 0 failures, 0 skips**, including 13 new checks. The earlier actual MSI native browser and CLI acceptance applies to the earlier revision; it is not a live retest of this changed preflight. The existing browser engine, typed browser action controller, upstream pins and release policy are unchanged. MSI was offline via the configured authorized NovaCloud maintenance connection during this review. No ordinary Chrome access, pairing, old-task reconciliation, runtime activation, local legacy retirement, or main-branch replacement was performed. The candidate still admits only a dedicated synthetic loopback fixture, not general daily ChatGPT browser tasks. Windows native integration retest and daily-profile acceptance remain required. Step 10 intentionally stays open.
