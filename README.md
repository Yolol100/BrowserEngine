# BrowserEngine 0.3.1 — native Browse candidate

One engine: the pinned upstream native Rust Browse build. The upstream source submodule is unchanged. Its earlier TypeScript implementation is upstream reference code, not a second installed motor. Our former TypeScript controller is archived at archive/typescript-adapter-0.2.2-20261214.

The native contract is tab-based, not session-based. The controller uses the real plain MCP tools status, tabs, snapshot, hover, fill, click, scroll and eval. It checks the exact approved dedicated browser, relay identity, tab/group/allowlist, document witness, STOP and each action result. Unknown outcomes are preserved, never blindly replayed. The ordinary Chrome profile is not authorized by these tests.

## Source and checks

```
git submodule update --init
npm test
```

The upstream CI build for the exact source pin is [Release run 379](https://github.com/anomalyco/browse/actions/runs/49157355050). upstream.lock.json records the actual native version, build ID and official Windows and extension archive hashes. The unsigned Windows build must obey existing OS execution policy. Keep local binaries, extension, profiles and pairing material outside Git in .runtime/. Do not run the general upstream installer on a daily profile. No unverified binary substitution or automatic update.

## Dedicated QA only

The existing fixture CLI requires a reviewed binary (exact pinned Windows SHA-256), dedicated local Browse home (named qa-state-*), pinned port, matching build ID and an explicitly paired dedicated QA browser. Local JSON config fields: browseExecutable, browserId, buildId, relayPort, runtimeHome, sha256. The relay must already be running in that dedicated home; automatic startup is disabled. Before MCP startup, the local version response must match the private Browse relay.json port, PID and instance ID in that exact home. A filename or matching version label is not enough. Default execution is the synthetic fixture. The optional public-read task below reads only an explicitly approved public HTTPS page in a dedicated QA profile; no credentials, arbitrary scripts, input actions on public sites, or existing personal tabs.

```
node src/fixture.mjs --scope-confirmed --config /absolute/path/to/private-config.json
```

The proof of relay tab absence is distinct from independent physical browser cleanup. The isolated native browser acceptance has passed; normal-profile acceptance has not. Keep old local code, R9, other repositories and the original main branch untouched until the latter. See VALIDATION.md.

### Reproduce isolated native browser QA

After acquiring and verifying the pinned artifacts into `.runtime/verified-windows/windows-x64/browse.exe` and `.runtime/extension/`, an operator may explicitly run the standalone harness with an already installed Playwright-core path (only a test witness, not a browser motor):

```powershell
node test/native-browser-qa.mjs --scope-confirmed <absolute-existing-playwright-core-path>
```

This creates and cleans a fresh disposable Chromium profile and dedicated local relay. It refuses occupied Browse ports and does not use the daily browser. It is not invoked by `npm test`.

The harness now runs the actual published fixture CLI in a private temporary home instead of invoking the controller directly. It verifies STOP refusal, preservation of an existing synthetic pending task, successful entry-point execution, observed task lock and release, independent browser tab/group cleanup, and the preservation of an untouched synthetic tab. The shared STOP still applies.

### Declarative public-read tasks (dedicated profile only)

A ChatGPT task can use the same CLI and native tab lifecycle by passing `--task <absolute-json-path>` after the config argument. The task JSON has exactly `mode: "public-read"`, `url`, `title`, and `marker` (expected literal visible page text). It opens a new readOnly tab, proves document identity, reads bounded visible DOM text using a fixed expression, closes exactly that tab and releases the task lock. No raw JavaScript from the task is accepted. HTTPS navigation and an exact origin are required; the hostname syntax check and upstream top-level origin restriction are not a network sandbox or proof of DNS safety. Use only operator-approved public pages in a dedicated uncredentialed QA browser. No private or signed-in site access, general interactive tasks, automatic pairing, or daily Chrome release is provided by this mode.

Optional native QA: append `--public-read-example` to the documented standalone harness command to read the official IANA Example Domains documentation in the same disposable browser. The read returns at most 12,000 characters, only after exact tab cleanup. The test does not change daily browser settings.

### One-shot ChatGPT public read through the existing local executor

The existing disposable-browser runner also supports one approved public-read task without running the synthetic regression workflow first. Pass an absolute local JSON file with the exact previously documented four-field task schema. The runner validates it before opening anything, refuses an existing pending task or overlapping isolated run, and uses the same pinned Browse native controller and official fixture entry point. It starts a fresh uncredentialed Chromium profile and local relay, pairs only that disposable extension, returns bounded verified page text after tab/group and process cleanup, and stores a content-free receipt. No automatic normal-profile access, persistent background service, API exposure or new browser motor. Task mode is intended only for specifically approved public pages, not arbitrary network destinations; the origin allowlist is not a network sandbox.

```powershell
node test/native-browser-qa.mjs --scope-confirmed <absolute-existing-playwright-core-path> --task <absolute-public-task-json-path>
```

The existing `--public-read-example` option and default synthetic QA remain available. If cleanup is uncertain, the outer lock/state is preserved and must be reconciled before another isolated run. No blind retry. Desktop Commander can invoke this one-shot command directly from an ordinary ChatGPT conversation on the authorized MSI. This is not a separately installed ChatGPT app or the user's ordinary Chrome profile.


## Ordinary Chrome: explicitly scoped public-read candidate

The official Chrome Web Store extension has been paired on the authorized MSI through its official setup page with a dedicated local loopback relay home. The extension is set to one group per task. Pairing material and the local connection file stay outside Git. No runtime service remains running between tasks.

The Windows-only candidate reuses the pinned native controller and accepts exactly the existing four-field public-read task JSON, with explicit scope confirmation for each task:

```powershell
node src/daily-public-read.mjs --scope-confirmed --task <absolute-public-task-json-path>
```

It requires the existing approved daily connection, one Chrome window, no STOP or unfinished Browse task, no known active legacy task or matching preserved legacy group, the pinned binary and the exact paired browser. It starts its own loopback relay, reconnects without pairing again, checks the task document and origin, independently witnesses the one-tab physical group and original tabs, and returns bounded content only after exact cleanup and lock release. In a collapsed task group Chrome UI Automation may omit the child from the visible tab count; the uniquely named physical group must still report exactly one tab and all pre-existing tab identities must be preserved.

This is a public-read development candidate, not unrestricted daily browser control. Do not use signed-in or private pages, arbitrary scripts, interactive actions or simultaneous legacy tasks. The legacy state check is not an atomic lock shared with the old Playwright router. Handoff, human takeover, pause/resume and broader task/recovery acceptance remain unverified. The original Playwright route and main branch remain unchanged.


## Daily Chrome synthetic interaction development (not general release)

The existing daily runner also accepts an explicitly scoped synthetic test plan:

```powershell
node src/daily-public-read.mjs --scope-confirmed --fixture-task <absolute-json-file>
node test/daily-interactive-qa.mjs --scope-confirmed --pause-only
```

The fixture plan is a bounded typed list of snapshot, move, type, click, scroll and pause actions against only the runner's own unique loopback document. No arbitrary site, selector, script, account or submission is admitted. The pause gate requires an exact session-bound fresh local resume signal; timeout, STOP, wrong signal or changed document refuses continuation. The separate QA operator simulates a resume and attempts one overlapping Browse task. The controller has opt-in native handoff support at the source level; actual user handoff is not enabled by the daily CLI or accepted for release.

A preserved synthetic fixture can be recovered only with explicit session scope and an independently known baseline tab count:

```powershell
node src/recover-daily-fixture.mjs --scope-confirmed --session <exact-session-id> --expected-visible-tabs <baseline-count>
```

Recovery proves the exact paired browser, relay, native task tab and loopback origin, physical one-tab group and existing tab preservation. It closes only that synthetic tab and never replays an uncertain action. A mismatched scope or uncertain close preserves state.

Daily public reads and the scoped pause-only QA work. Ordinary Chrome click and wheel acceptance is still blocked: the same store extension and pinned runtime pass both in disposable Chromium but the daily profile does not. Do not use the synthetic CLI for real websites, promote the daily route or retire Playwright. Human takeover, visual cursor quality, shared legacy atomic exclusion and long general tasks remain unaccepted.


## Daily Chrome input repair and unified candidate entry

This section supersedes the earlier ordinary-Chrome click/wheel blocker for the explicitly scoped synthetic fixture. Use the existing native Browse runtime with its documented per-owned-tab keepVisible option, only in the explicit fixture modes. No global foreground permission, Chrome preference change or public-read focus emulation is required. The native controller independently verifies trusted clicks and wheel events; a bounded read-only scroll settling check prevents following input/pause until the document is stable.

```powershell
node src/browser-task.mjs --scope-confirmed --task <absolute-public-read-json>
node test/daily-interactive-qa.mjs --scope-confirmed --visible
node src/browser-task.mjs --scope-confirmed --fixture-handoff-task <absolute-synthetic-plan-json>
node src/browser-task.mjs --scope-confirmed --fixture-preview-task <absolute-synthetic-plan-json>
node src/browser-task.mjs --scope-confirmed --legacy-plan-only <absolute-legacy-plan-json>
```

The new candidate entry defaults to Browse for the existing public-read schema; unsupported tasks refuse and there is no implicit fallback. The durable shared browser lease is used by the daily Browse CLI and the new pinned legacy plan-only gate, with serialized synthetic recovery. It does not protect direct calls to the unchanged active legacy launcher; actual active-router migration is not accepted. The owned pending record replacement only retries bounded transient local file-rename errors after checking its owner, never browser actions.

Native handoff is enabled only for an explicitly scoped synthetic plan. A real user must complete the official handoff UI; a timeout preserves the exact task without replay. The task preview uses native viewport screenshot bytes and a trusted pointer-event witness from only its own synthetic document. A separate renderer provides a black pointer, blue glow and status bar, and an independent disposable rendering witness checks exact geometry (including scrollbar-excluded client viewport). This is a verified preview frame, not continuous live cursor or a modified Chrome extension; neither screenshot nor private configuration is stored in Git. Playwright is used only as the independent rendering test witness, not as this task motor.

Daily interactive synthetic input, the repeated scoped plan and timeout recovery are accepted. Genuine user continuation, live-view integration, migration of the actual old router to the shared gate, and general interactive external-site acceptance remain required for unrestricted release. Main and the existing daily router are unchanged.


## Public interaction, live presence and staged legacy migration

The following are development-only acceptance entrypoints using the existing pinned Browse engine and disposable Chromium QA profile:

```powershell
node test/native-browser-qa.mjs --scope-confirmed <absolute-playwright-core-path> --public-navigation-qa
node test/native-browser-qa.mjs --scope-confirmed <absolute-playwright-core-path> --live-presence-qa
node test/staged-legacy-gate-qa.mjs --scope-confirmed
```

The public navigation QA is limited to two exact anonymous IANA documentation URLs. It requires a disposable network guard, one plain same-origin anchor with the exact expected name and URL, native click and destination/document readback, native scroll and exact tab cleanup. It is not a general external-site action mode and is not added to the ordinary daily public-read CLI.

The live fixture QA uses a transient authenticated-by-random-path loopback SSE viewer with native viewport PNGs, verified trusted pointer coordinates, black cursor/blue glow and RUN/PAUSED state. No stored images, external port or viewer input control. Frames are emitted at verified action boundaries, not a 24/60-fps continuous stream. Use `--fixture-live-task` only for explicit synthetic QA; daily live acceptance is not complete. A successful browser action is recorded before its visual preview; capture retries are read-only and bounded. Native automatic field scrolling is settled before capture. Genuine user confirmation remains separate from synthetic pause signals. The preview is not integrated into the ChatGPT live card.

The staged `src/legacy-router-shared.ps1` preserves the original R9 flags and receipt contract while acquiring the same durable cross-route lock. It has been run only in actual plan-only mode, including a blocked collision. Unknown dispatched outcomes retain the lease. It is not installed on the active route. Migration requires an approved local session, exact pinned original backup, tested execution and rollback; do not substitute a direct local executor for absent NovaCloud authority. The original launcher remains byte-for-byte unchanged.

Completed synthetic recovery accepts an explicit `--completed` argument only for a matching completed record, absent relay tabs and group, dead original process, and an independently checked current inventory. It closes no tab and does not retroactively claim a failed original baseline witness succeeded. Unknown ordinary tabs must remain untouched.


## Daily Chrome live preview acceptance - development only

The full ordinary Chrome synthetic live plan now passes with the task-local viewer. The post-fill capture path can re-sample a late wheel/scroll change only in the synthetic fixture. It requires stable geometry, pointer and scroll/wheel counters, preserves the verified input/click/result and pointer down/up/raw-click witnesses, and never dispatches another input to repair an image. The scoped development test is:

```powershell
node test/daily-interactive-qa.mjs --scope-confirmed --live
```

This passes ordinary-profile synthetic live frames; it is still an action-boundary loopback preview, not a continuous FPS stream or a ChatGPT card integration. The physical human Continue test and authorized migration/execution of the active router remain outstanding. No active launcher or access scope change.


## Staged legacy execution acceptance

The shared legacy gate has now passed an actual isolated Playwright local-form QA execution, preserving the ordinary Chrome window, tab runtime IDs, selected tab and group baseline, with the original active launcher unchanged. Run only the fixed synthetic fixture:

```powershell
node test/staged-legacy-execution-qa.mjs --scope-confirmed
```

This proves staged gate execution compatibility for the existing explicit isolated Playwright fixture route; it does not activate or migrate the active router and does not establish compatibility for all old route schemas. The old R9 normal-profile public-content route leaves a task tab open and returns verified accessibility items; the new Browse public read closes its owned tab and returns bounded page text. Do not silently substitute one contract for the other. The authorized NovaCloud MSI session and an exposed compatible dispatch action are still required for live migration. The separate CloudComputer browser card cannot be assumed to attach to the MSI viewer. Real human Continue remains untested.


## External-practice regression QA

The controller now requires valid nonnegative trusted-event counters, exact one-step pointer-down/up/raw-click and button activation witnesses for a fixture click, unchanged input on click, unchanged result/button activation during fill, and unchanged form/physical-click witnesses during hover, scroll settling and pause. Only an already-verified fixture fill or scroll can trigger bounded read-only settling and image recapture for late wheel events. No input replay is permitted. Public-page text remains data; a fixed public-read plan does not interpret page text as additional tool instructions.

Run `node --test test/*.test.mjs` (84 tests at this revision). The native isolated live-presence and ordinary Chrome live-fixture harnesses both passed. See VALIDATION.md for sources, reproduced failures and real test evidence. This is not a full browser-agent benchmark, unrestricted network/security acceptance or human handoff acceptance.


## Unified candidate: explicit isolated Playwright fixture

The candidate `src/browser-task.mjs` now also supports `--scope-confirmed --legacy-fixture-task <absolute-task-json>`. This route admits only the exact previously proven Playwright synthetic local-form fixture: schema 1, local-form-qa, independent, local-test, provider playwright, existingProfile false, descriptor suite synthetic-form. It sends a canonical fixed task to the staged shared PowerShell gate, without granting general legacy execution rights. All other legacy routes remain plan-only at this entrypoint. Browse remains the candidate default for its supported task contracts. No automatic fallback or retry.

The real regression harness `node test/staged-legacy-execution-qa.mjs --scope-confirmed` exercises this unified entrypoint for actual fixture execution. The existing active R9 launcher has not been replaced. This is a development-only integration, not the ChatGPT live-card connection or human handoff acceptance.
