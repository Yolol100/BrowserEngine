# Native migration candidate — 2026-12-14

Status: SOURCE_MIGRATION_CANDIDATE; real native MCP smoke on MSI passed before adapter rewrite; browser acceptance pending.

Upstream run 49157355050 succeeded for the exact pinned source commit. Windows archive SHA-256 and extracted executable matched; matching extension archive and ZIP hash matched. On MSI the binary reports 0.4.1-dev.379, build ID 2026-12-13T20:05:48.000Z. Real native isolated MCP smoke returned 26 plain tools, protocol 2025-06-18, zero tabs and no browser connected; both child processes closed, temporary state removed. Native contract differs from the archived 0.2.2 adapter. The prior 33 Windows tests apply only to that archived version. Final native regression and browser acceptance require separate receipts.

No daily profile connection, production deployment or old local deletion. Previous records are preserved in archive/typescript-adapter-0.2.2-20261214 and archive/pre-browse-20261214.
