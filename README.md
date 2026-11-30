# BrowserEngine

A small, on-demand Playwright development and compatibility canary for GitHub Codespaces. It checks whether a non-root Linux environment can run compatibility checks with Chromium, Firefox or WebKit and perform basic browser tests on synthetic pages.

**Version 0.1.2 — experimental.** This is not a production browser service, remote MCP server, or general-purpose automation endpoint.

## What it tests

- Temporary file creation, reading and cleanup.
- Playwright import and explicit engine selection; Chromium sandbox requested, Firefox and WebKit use their bundled defaults. A mandatory conservative namespace probe blocks all three engines when unavailable.
- Browser context creation, navigation and synthetic form interaction.
- Isolation between two browser contexts.
- Confirmed interception and abortion of a disallowed request.
- Screenshot generation and SHA-256 fingerprinting (no screenshot file is saved).
- Browser cleanup and explicit reporting of failed or unexecuted checks.

No real websites, accounts, credentials, applications or personal information are used. Browser request interception is not proof of OS-level network isolation.

## Cost and privacy requirements

Use personal GitHub billing, verify remaining included Codespaces compute **and** storage, and keep a hard stop at $0 additional spend. Do not create a Codespace if this cannot be confirmed.

Choose the smallest available 2-core machine and the shortest practical idle timeout (five minutes if available). Stopping a Codespace stops compute use but storage can continue to count against the included allowance. No prebuilds, public port forwarding or automatic provisioning are required.

This repository is public. Never commit tokens, credentials, browser profiles, storage state, personal data, logs, screenshots or other runtime evidence. The ignore file is a precaution, not a guarantee.

## Quick start

1. On GitHub, open **Code → Codespaces → Create a Codespace on the experimental v0.1.2-multibrowser branch (or switch an existing clean checkout to that branch)**. Verify the cost requirements above first.
2. Wait for the development container to initialize. No npm installation or test is triggered automatically.
3. In the Codespaces terminal, verify that the user is non-root and Node.js is supported:

```bash
id -u
node -v
npm test
```

The expected Node.js major version for the configured container is 22. Do not continue if the UID is 0 or the unit tests fail.

4. Run the cheap, read-only compatibility diagnostic before any browser installation. Only proceed if it reports PREFLIGHT_PASS. Firefox is the first candidate, not an automatic fallback:

```bash
CANARY_BUDGET_CONFIRMED=yes npm run diagnose -- firefox
```

5. Install the pinned Playwright dependency and Firefox only if the diagnostic passed:

```bash
npm install --ignore-scripts
npm run install:firefox
```

Do not change kernel security settings, container privileges or sandbox configuration. If installation fails, stop and inspect the error.

6. After confirming the cost requirements, run the bounded canary:

```bash
CANARY_BUDGET_CONFIRMED=yes timeout -k 5s 90s npm run canary -- firefox
```

This variable acknowledges the budget check; it does not enforce billing. The timeout limits the test process, not the Codespace uptime.

7. Inspect the final JSON result privately. Stop the Codespace explicitly at [github.com/codespaces](https://github.com/codespaces) and verify its stopped status. Delete it only after saving any required work and confirming it is no longer needed.

## Other engines

For separate authorized compatibility tests substitute `chromium` or `webkit` for `firefox` in the diagnostic and canary commands, and use `npm run install:chromium` or `npm run install:webkit`. Never run a different engine automatically after a failure. The namespace diagnostic is a deliberately conservative prerequisite, not proof of effective sandboxing. Firefox may lose protections when unprivileged namespaces are denied; do not continue on such a host. See [Mozilla security warning](https://support.mozilla.org/en-US/kb/linux-security-warning). Playwright uses patched browser builds for testing, not normal browsing.

## Results and acceptance

| Field or exit code | Meaning |
| --- | --- |
| `status: FUNCTIONAL_PASS` / exit 0 | Every planned functional check passed |
| `status: FAIL` / exit 1 | At least one check failed or was not executed |
| `status: BLOCKED` / exit 2 | A preflight requirement was not met |
| `sandbox_assurance: UNVERIFIED` | Effective OS-level sandbox assurance has not been independently established |
| `production_go: false` | Not approved for production or untrusted browsing |
| timeout exit | The external time limit was reached; stop the Codespace and investigate |

The functional checks are marked PASS, FAIL or NOT_RUN. A missing or unexecuted check never qualifies as a functional success.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Codespaces usage blocked | Check included compute/storage and the $0 hard stop. Do not raise the budget. |
| NOT_CODESPACES | Run the canary only inside the intended Codespace. |
| BUDGET_NOT_CONFIRMED | Confirm the actual GitHub billing conditions before setting the acknowledgment. |
| NON_ROOT_LINUX_REQUIRED | Use the configured non-root node user; do not launch the browser as root. |
| Playwright import or executable missing | Check npm installation and run the documented browser installation once. |
| Missing Linux dependencies | Inspect the supported installation output; stop if the environment cannot provide dependencies. |
| USER_NAMESPACE_UNAVAILABLE | Stop before downloading or launching a browser. Ask the provider about supported sandbox prerequisites. |
| UNSUPPORTED_SECURITY_OVERRIDE | Stop and inspect inherited configuration; do not weaken security. |
| No usable sandbox / sandbox launch failure | Stop. Do not use --no-sandbox, privileged containers or kernel/security workarounds. |
| Functional check fails | Inspect failure_stage and check statuses; do not treat NOT_RUN as PASS. |

## Repository layout

| File | Responsibility |
| --- | --- |
| .devcontainer/devcontainer.json | Node.js 22 Debian development environment; no automatic port forwarding |
| package.json | Single version source, pinned dependency and npm commands |
| policy.mjs | Preconditions, sandbox launch options and functional acceptance |
| diagnose.mjs | Bounded namespace probe and preflight report |
| checks.mjs | Synthetic fixtures and test helpers |
| canary.mjs | Bounded browser compatibility test (run using the external timeout above) |
| test.mjs | Offline unit and policy regression tests |
| .gitignore | Exclusion of common sensitive runtime artifacts |

## Current validation and limitations

- Offline Node.js unit tests and JavaScript syntax checks are available without installing Playwright.
- The Playwright version is pinned; a registry-generated lockfile is still required for fully reproducible installation. Generate and verify it in the authorized development environment.
- Codespaces provisioning, browser dependency installation, effective sandboxing and actual browser execution require a live test.
- Automatic start/stop, a private authenticated MCP interface and ChatGPT integration are not implemented.
- Codespaces is a development and testing environment, not a permanent general-purpose browser service.

## References

- [GitHub included Codespaces usage](https://docs.github.com/en/codespaces/troubleshooting/troubleshooting-included-usage)
- [Starting and stopping a Codespace](https://docs.github.com/en/codespaces/developing-in-a-codespace/stopping-and-starting-a-codespace)
- [Playwright system requirements](https://playwright.dev/docs/intro#system-requirements)
- [Playwright browser installation](https://playwright.dev/docs/browsers)
- [Playwright Docker and sandbox considerations](https://playwright.dev/docs/docker)
