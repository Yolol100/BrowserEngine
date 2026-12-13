# Upstream and migration provenance

| Source | Reviewed revision | Use |
|---|---|---|
| [Browse](https://github.com/anomalyco/browse/tree/5f5735d8af47f27aa7b5a32d40840c659ce8c0d1) | 5f5735d8af47f27aa7b5a32d40840c659ce8c0d1 | Sole engine, pinned source submodule. MIT. |
| [BrowserMCP](https://github.com/jackwener/BrowserMCP/blob/c167ea08ad7c51cd8fbeb39fba10dc70e1efbcde/docs/tab-lifecycle.md) | c167ea08ad7c51cd8fbeb39fba10dc70e1efbcde | Lifecycle design: explicit tab ownership, preserve borrowed tabs, verify and finalize. No copied implementation or additional runtime. Apache-2.0. |
| [Universal Agent Browser Bridge](https://github.com/code-x-coffee/universal-browser-bridge/blob/c8fa97a186a2d7ba6ca9dfc9e273f7254091816d/src/tab-lease.ts) | c8fa97a186a2d7ba6ca9dfc9e273f7254091816d | Adapted exclusive task lease with stale generation checks. MIT. |
| Previous Webactueel R56/R57 candidate | 2026-12-14 | Adapted proof-before-close, STOP, exact document identity, no replay and pending-state preservation. No legacy runtime dependency. |

Browse contract reviewed at the pinned revision: cli/src/mcp/session.ts, cli/src/mcp/execute.ts, cli/src/mcp/browser.ts, cli/src/mcp/schema.ts, cli/src/relay/schema.ts, cli/src/http-api.ts (combined status inventory), cli/src/update/auto-update.ts (effective update setting) and cli/src/session-manager.ts. All upstream license notices must remain intact. See LICENSES/ for notices from the incorporated code. The unmodified upstream submodule retains its own licensing.

The integration intentionally avoids copying redundant browser transports, session stores, Chrome extensions, account discovery or credential handling. General browser usage, Windows pairing, Chrome group lifecycle, concurrent human interaction, native scrolling, remote ChatGPT transport and release are not yet accepted.

## Native migration

The pinned upstream commit has replaced the former TypeScript session model with a Rust tab model (rust/PLAN.md, rust/crates/browse-relay/src/tools.rs, browser.rs, rust/crates/browse-core/src/lib.rs and rust/crates/browse/src/mcp.rs). Use the real native tab contract. Release run 49157355050 built and published the exact commit as 0.4.1-dev.379. The Windows artifact and matching extension are pinned by digest in upstream.lock.json. The earlier Webactueel 0.2.2 adapter remains archived; do not run both.
