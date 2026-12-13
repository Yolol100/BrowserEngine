# BrowserEngine 0.3.0 — native Browse candidate

One engine: the pinned upstream native Rust Browse build. The upstream source submodule is unchanged. Its earlier TypeScript implementation is upstream reference code, not a second installed motor. Our former TypeScript controller is archived at archive/typescript-adapter-0.2.2-20261214.

The native contract is tab-based, not session-based. The controller uses the real plain MCP tools status, tabs, snapshot, hover, fill, click, scroll and eval. It checks the exact approved dedicated browser, relay identity, tab/group/allowlist, document witness, STOP and each action result. Unknown outcomes are preserved, never blindly replayed. The ordinary Chrome profile is not authorized by these tests.

## Source and checks

```
git submodule update --init
npm test
```

The upstream CI build for the exact source pin is [Release run 379](https://github.com/anomalyco/browse/actions/runs/49157355050). upstream.lock.json records the actual native version, build ID and official Windows and extension archive hashes. The unsigned Windows build must obey existing OS execution policy. Keep local binaries, extension, profiles and pairing material outside Git in .runtime/. Do not run the general upstream installer on a daily profile. No unverified binary substitution or automatic update.

## Dedicated QA only

The existing fixture CLI requires a reviewed binary (exact pinned Windows SHA-256), dedicated local Browse home (named qa-state-*), pinned port, matching build ID and an explicitly paired dedicated QA browser. Local JSON config fields: browseExecutable, browserId, buildId, relayPort, runtimeHome, sha256. The relay must already be running in that dedicated home; automatic startup is disabled. No real website, credentials, general scripts or arbitrary tab access.

```
node src/fixture.mjs --scope-confirmed --config /absolute/path/to/private-config.json
```

The proof of relay tab absence is distinct from independent physical browser cleanup. Until actual isolated and normal-profile acceptance, keep old local code, R9, other repositories and the original main branch untouched. See VALIDATION.md.
