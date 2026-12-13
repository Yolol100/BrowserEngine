# Webactueel BrowserEngine — Browse foundation

**0.2.2 migration candidate — not released or installed.** Browse is the only browser runtime. This repository adds a small guarded task controller, a pinned upstream source checkout and an offline regression suite. It does not ship another Chrome extension or a second browser daemon.

## Source and build

`vendor/browse` is a Git submodule pinned to the reviewed Browse 0.4.0 development commit. Clone this repository with submodules, or initialize the submodule in a clean checkout. Follow the upstream build documentation in the pinned checkout; do not run install or pairing scripts automatically. An exact reviewed Windows executable and separately approved local browser pairing are required before a real test. The public source does not contain local pairing information.

```
git submodule update --init --recursive
npm test
```

The wrapper uses Browse's real stdio MCP contract: status, session_new, execute and session_delete. It creates an explicit new session with an exact origin allowlist, verifies relay instance, browser, session, owned target and document identity, serializes task work, verifies effects and closes only a proved relay-owned session. No personal-tab adoption, unrestricted execute entry point, automatic reconnect or fallback. The pinned status response supplies both inventories, reducing the seven-action fixture from 43 to 26 MCP calls without removing pre/post ownership checks. Browse's own background groups, human handoff, session catalog and browser-side protections remain authoritative. The wrapper is not a security boundary against arbitrary web content.

## Offline tests and candidate fixture

`npm test` needs only Node.js 22+ and no network or browser. The mocks test the wrapper, not Browse's actual browser runtime. The real fixture is restricted to a fresh loopback page with synthetic values. It is **not** a general live-profile release. The operator must review the pinned build, local pairing, user approval, browser identity and existing sessions before starting it. Use a dedicated QA profile first. For a pinned QA run the owner must approve the exact build and set the dedicated Browse instance to update mode off. The controller verifies the reported build identity, effective update mode, local endpoint and unchanged relay instance; it never changes global settings.

Create a private local JSON configuration outside this repository containing exactly `browseExecutable` (absolute path to the reviewed browse executable), `sha256` (reviewed binary hash), `buildId` (exact reviewed relay build ID from the approved build) and `browserId` (explicitly approved paired QA browser). Do not commit it. With the approved QA connection active:

```
node src/fixture.mjs --scope-confirmed --config /absolute/path/to/private-config.json
```

No real site, account, arbitrary script, payment or credential is accepted by this fixture runner. Local pending state lives in the owner's private `~/.webactueel-browserengine` directory. A STOP file blocks new actions. Uncertain operations preserve the pending record and poison the connection; reconcile them rather than replaying. A proved pre-dispatch refusal, including a native synchronous spawn rejection on Windows or a failed local executable launch with a settled startup process, clears its own lock only after verified transport/server shutdown. A successful run verifies the session and target are absent from the relay, but a real browser-side inventory is still needed to prove tab/group removal. The local transport and fixture server must also close before pending state is cleared. Do not treat an offline PASS as Chrome acceptance.

## Consolidation and rollback

- Previous BrowserEngine source: archive/pre-browse-20261214 (exact original commit).
- Browse is the sole engine; BrowserMCP and Universal Agent Browser Bridge are consulted only for missing lifecycle and ownership safeguards. No parallel installation.
- R57-style task identity, STOP, effect verification and preserve-on-uncertainty are retained in the new controller. Local old implementations and active R9 / other services are not removed before inventory, recoverable archive and end-to-end acceptance.
- Do not publish private runtime receipts, profiles, keys, signed-in tabs or configuration to this public repository. No paid services or automatic CI deployment.

See UPSTREAM.md for provenance and licensing.
