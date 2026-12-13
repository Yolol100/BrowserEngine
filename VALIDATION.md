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

## Windows native public-read development acceptance — 2026-12-14

Status: **PASS_NATIVE_PUBLIC_READ; DAILY_CHROME_NOT_RELEASED**.

The earlier 0.3.0 relay identity change (commit `9eb2d0879b8a5e7da347ad5dbe290f75bddfe7ff`) was fetched to the MSI and passed all 45 regression tests and the actual isolated native fixture CLI (process 14760, exit 0, combined 16.75 s). Version 0.3.1 adds an optional declarative public-read task to that same CLI/controller. The task accepts an exact public HTTPS URL, expected title and literal text marker, creates only a new read-only tab, verifies the document and ownership, uses a fixed bounded DOM-text expression (not task-supplied JavaScript), and returns text only after verified cleanup. The upstream native Browse engine, pinned Windows artifact and extension remain unchanged. No new engine or installed browser bridge.

The initial example.com test navigated to the expected title but could not verify body text. Both native snapshot and fixed DOM-text attempts refused to return an unverified result. A diagnostic fresh disposable trial independently confirmed that native and browser-side DOM reads returned 917 characters without the expected marker, with document readyState complete and no h1/h2. No certificate, permission, or scope gate was weakened. Anonymous HTTPS GET from MSI returned 200 for example.com (577 HTML characters, expected title but no h1) and IANA's official Example Domains documentation (5086 characters, matching title and h1). The latter was selected as the public acceptance target rather than relaxing content verification. Earlier refused trials closed all their disposable browser/relay processes and removed their temporary state. Their uncertain task was not replayed in the same session.

Final tested source: `9e220ec5584ee26c78bbbb792fcd584566ae125b`. On MSI (Windows, existing direct Desktop Commander), `npm test` passed **52/52, 0 failures, 0 skips**. The standalone actual CLI harness with `--public-read-example` passed on https://www.iana.org/help/example-domains, process 4900, exit 0. Combined fetch/test/browser runtime 17.38 s; not a browser latency benchmark. The previous six actual local browser actions and trusted wheel witness passed in the same test, along with STOP and existing-pending-record refusal. The actual public read had two verified actions (navigate/read), expected text verified, exit 0, task lock cleared and transport closed. Independent Chromium tab/group inventory proved creation, background operation, exact tab/group removal and preservation of the active synthetic sentinel. All test browser/relay/pairing/CLI processes closed and temporary state was removed. The harness uses Playwright only to launch a fresh test profile and independently witness native Browse actions; Browse remains the sole browser motor for tasks.

Limitations: this is a real isolated public-read acceptance, not a persistent callable ChatGPT integration or a general interactive daily-profile release. The URL syntax and top-level origin allowlist are not a DNS or network sandbox. The old exact legacy task was read only and still reports failed_preserved / TASK_GROUP_PRESERVED_NOT_COMPLETED; no existing personal tabs, credentials, daily profile, or recovery record were modified. Normal Chrome recovery/consent, normal-profile practical acceptance, unrestricted/general task scope, legacy local retirement and main-branch promotion remain outside the proven scope. Step 10 remains open. The original main and archive branches remain intact.

## Cross-tool ordinary ChatGPT one-shot task acceptance — 2026-12-14

Status: **PASS_NATIVE_PUBLIC_TASK; DAILY_PROFILE_NOT_RELEASED**.

Existing connector checks: direct Desktop Commander MSI online and actual terminal access proved; NovaCloud MSI maintenance connection offline; native VPS healthy (32% used disk), Linux x86_64, Node v24.23.0, Chrome 158.0.8127.107. The VPS's shell command named browse resolves to /usr/bin/xdg-open, NOT the pinned Anomaly Browse runtime. No VPS browser was launched and no VPS package/service was changed. NovaCloud VPS independently fetched https://www.iana.org/domains/reserved over HTTPS, status 200, expected title/marker verified. CloudComputer authenticated, existing agent browser closed; n8n search for BrowserEngine found zero workflows. Workspace connection enumeration returned zero active workspace connections (not a statement that personal plugins are absent). Plugin discovery found no dedicated installed BrowserEngine task connector; no new plugin or permissions change was needed.

The existing standalone disposable runner gained a task-only mode accepting the existing four-field public-read JSON. It validates input before any runtime claim, checks the real STOP and pending record, claims an exclusive outer run lock, reuses the pinned Browse controller/CLI and returns bounded text only after physical group/tab and process cleanup. No duplicate browser motor or persistent daemon. The native motor and all 52 earlier unit-test sources are unchanged.

Actual ordinary ChatGPT task: Desktop Commander created one explicit local task JSON and invoked the runner on MSI (source `134e29470c62a0fb7c27defd7783f101c33f9889`, process 5604, exit 0, total command runtime 8.64 s including Git update). PASS_NATIVE_PUBLIC_TASK on IANA reserved-domains page: exact title/marker, 2,489 returned characters, navigate/read, task tab/group created in background and removed, sentinel preserved, task lock and outer lock cleared, disposable CLI/MCP/relay/pairing/browser closed and temporary state removed. The tool response returned actual page text to this chat; persistent receipt stores only metadata, not page text. The task file was removed.

An invalid-input test initially hit a PowerShell stderr handling problem because argument validation threw before the structured result handler. Source `d62709358c9b59d0ab8d8976de9a858b07c730e6` returns a concise structured pre-dispatch refusal instead. Actual MSI process 23160 verified a loopback HTTP task was refused with PUBLIC_HTTPS_REQUIRED, dispatched=false, exit 2, no runtime state or outer lock. The unchanged valid regression path then passed the actual six-action native CLI, STOP, preserved synthetic existing pending record, trusted wheel, background group/sentinel preservation, physical cleanup, all child shutdowns and outer lock release; combined process exit 0 (14.04 s). The earlier valid public task proof is for the prior source; this final change only restructures error reporting before runtime creation. No ordinary Chrome profile, legacy recovery record, active R9 route, customer service or production was changed. This route is callable from ordinary ChatGPT through the existing direct Desktop Commander tool, not a new persistent app or unrestricted/general input control. Daily profile recovery and consent remain necessary for daily Chrome; step 10 is not executed.
