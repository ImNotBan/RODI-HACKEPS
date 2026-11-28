# Onboarding autònom d'ECC

Aquest runbook permet que el mateix Codex o Claude Code prepari ECC a l'entorn local d'un membre de l'equip. ECC s'ha d'instal·lar des de la [font oficial](https://github.com/affaan-m/ECC) i una sola vegada per harness.

## Com utilitzar aquest document

Des de l'arrel del repositori, inicia Codex o Claude Code i envia-li:

```text
Read AGENTS.md and docs/ecc-onboarding.md completely. Execute the ECC onboarding runbook for your current harness. You are authorized to install or update the official ECC plugin in your local user configuration, but not to modify project source files, commit, push, install unrelated components, or enable additional MCP servers. Stop and report if you find duplicate or conflicting ECC installations.
```

La resta del document està escrita com a contracte d'execució per a l'agent.

---

## Agent execution contract

### Objective

Install or verify the official ECC `2.2.3` plugin for the active harness, preserve the repository, and return evidence that exactly one ECC installation is enabled.

### Authorized changes

- Install or update ECC in the local configuration of the current harness.
- For Claude Code, use user scope and the `standard` hook profile.
- For Codex, use its native marketplace/plugin lifecycle and accept only the trust prompt for the official `affaan-m/ECC` source.

### Forbidden changes

- Do not modify repository files.
- Do not commit or push.
- Do not install ECC through more than one method for the same harness.
- Do not use a full manual/profile installation on top of a native plugin installation.
- Do not copy ECC skills, agents, hooks, or rules into this repository.
- Do not add MCP servers, language rules, credentials, or unrelated packages.
- Do not delete or repair conflicting installations without reporting the exact conflict first.
- Do not expose tokens, credentials, private paths, or configuration contents in the report.

## Procedure

### 1. Read project instructions and preserve state

Read `AGENTS.md` completely. Confirm that the current directory is the Rodi Vision repository and capture the initial state without changing it:

```bash
pwd
git status --short --branch
```

Use Git from inside WSL. Record the initial `git status` so it can be compared after setup.

### 2. Detect the active harness

- If running as Claude Code, follow only the Claude Code path.
- If running as Codex, follow only the Codex path.
- If the user explicitly requested both, execute both paths independently.
- If the active harness cannot be determined, ask one concise question and do not install anything yet.

### 3. Check prerequisites

For every path:

```bash
git --version
node --version
npm --version
```

Node.js must be version 18 or newer.

For Claude Code:

```bash
claude --version
claude plugin list --json
claude plugin marketplace list --json
```

Claude Code must be version 2.1 or newer.

For Codex:

```bash
codex --version
codex plugin list --json
```

If a prerequisite is unavailable or below the required version, stop and report the missing prerequisite. Do not install unrelated system software automatically.

### 4. Inspect before installing

Determine whether `ecc@ecc` is already installed for the current harness.

- If exactly one valid installation is enabled, do not reinstall it. Continue to verification.
- If no installation exists, use the matching installation path below.
- If duplicate scopes, legacy copies, manual installs, or conflicting marketplace entries exist, stop and report them. Do not guess which installation to remove.

### 5A. Claude Code installation

Use the official guided setup pinned to the team's ECC version:

```bash
npx ecc-universal@2.2.3 setup
```

Choose:

- scope: `Global user`;
- hooks: `Standard`;
- plugin: `ecc@ecc` from `affaan-m/ECC`.

Do not additionally run a manual ECC installer or copy hooks into `settings.json`. Claude Code 2.1+ loads the plugin hooks automatically.

If interactive execution is not available, stop and ask the user to take over for the guided selections. Do not invent flags or select a different install method silently.

### 5B. Codex installation

Use the native Codex marketplace and plugin commands:

```bash
codex plugin marketplace add affaan-m/ECC
codex plugin add ecc@ecc
```

Do not also run the legacy ECC-to-Codex synchronization script. Native plugin installation and legacy sync must not be stacked.

### 6. Verify

For Claude Code:

```bash
claude plugin list --json
```

Confirm that exactly one enabled `ecc@ecc` installation exists. Tell the user to start a new Claude Code session and run `/plugin list` if session-level verification is still required.

For Codex:

```bash
codex plugin list --json
```

Confirm that `ecc@ecc` is installed and enabled from the official `affaan-m/ECC` marketplace.

For both harnesses, verify the repository remained unchanged:

```bash
git status --short --branch
```

Compare it with the initial state. ECC onboarding must not create or modify project files.

## Required handoff

Return a compact report with:

```text
Harness:
Harness version:
ECC action: already installed | installed | updated | blocked
ECC version:
Install source:
Scope and hook profile, when applicable:
Verification command and result:
Repository status before/after:
Conflicts or required user action:
```

Never claim success unless the harness's plugin listing confirms `ecc@ecc`.

## Troubleshooting boundaries

- `command not found`: report which prerequisite is missing.
- npm version/cache error: run `npm view ecc-universal version` and report the result; do not switch to an unofficial package.
- duplicate ECC entries or hooks firing twice: stop and report the detected install methods or scopes.
- marketplace or trust failure: preserve the exact error and ask the user to resolve authentication or trust.
- project settings enable `ecc@ecc`, but the plugin is absent locally: install it using the single matching path above.

Official identifiers:

- source repository: `affaan-m/ECC`;
- Claude/Codex plugin: `ecc@ecc`;
- npm package: `ecc-universal`.
