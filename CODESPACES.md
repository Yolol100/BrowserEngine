# Codespaces development canary

Development and testing only, not a production browser service. Use personal billing and verify remaining included compute and storage plus a hard stop at $0 additional spend before creating a Codespace. Select 2 cores and a five-minute idle timeout if available. Stopped instances still consume storage. Keep tokens, personal data, session state and runtime evidence out of this public repository.

Open Code > Codespaces > Create codespace on main. Wait for devcontainer setup. In the terminal run:

```bash
id -u
node -v
npm test
npm run install:browser
CANARY_BUDGET_CONFIRMED=yes timeout -k 5s 90s npm run canary
```

Run only after confirming the cost gate; the variable is a manual acknowledgment, not billing enforcement. Do not run the browser as root or disable sandboxing. OS dependency installation may use normal devcontainer package privileges; do not modify sandbox policy or kernel security. Stop explicitly at https://github.com/codespaces after testing; the command timeout is not an uptime limit. Verify stopped status.

Only fixed synthetic pages are tested. `functional_pass: true` is not production approval or proof of OS-level isolation. `sandbox_assurance: UNVERIFIED` and `production_go: false` remain until independent review. No public forwarding, remote MCP, or automatic lifecycle control is implemented. Do not use this as a general-purpose hosted browser service.
