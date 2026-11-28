# Rodi Vision Agent Instructions

This file is the canonical source of repository instructions for Codex, Claude Code, and other AI agents. `CLAUDE.md` imports this file and must not duplicate it.

## Current phase and boundary

The project is in **MVP implementation**.

The team has approved this minimal architecture:

- React + TypeScript frontend, scaffolded with Vite.
- Python backend with FastAPI.
- Python vision functions behind small HTTP endpoints.
- A team-owned JSON contract; there is no organizer-mandated schema.
- Synthetic mock responses first, replaced incrementally by real algorithms.
- No database, authentication, queues, microservices, or persistent private media unless a demonstrated need is approved.

Current implementation priorities:

- Deliver one complete mobile-first inspection flow early.
- Keep manual correction available when an algorithm is incomplete.
- Keep algorithm functions independent from FastAPI so they can be tested and replaced.
- Do not commit, push, publish, or upload private data automatically.
- Do not turn working assumptions into confirmed challenge requirements.

Read the existing repository state before editing. Preserve user changes and keep the documentation lightweight for a 24-hour hackathon.

## Source-of-truth map

Always read this file first. Then load only the context needed for the task:

| Need | Canonical source |
| --- | --- |
| Challenge facts, scoring, resources, constraints, deliverables | `docs/challenge.md` |
| Requirements, acceptance evidence, inferences, open questions | `docs/requirements.md` |
| Stable HTTP endpoints, payloads, errors, and algorithm integration | `docs/api.md` |
| Human/agent coordination, Git workflow, handoffs, ECC usage | `docs/collaboration.md` |
| Project entry point and future run commands/services | `README.md` |

Rules:

- Do not copy complete sections between documents; link to the canonical owner.
- If two sources conflict, surface the conflict instead of silently choosing one.
- Keep ephemeral status, assignments, and experiment results out of stable documentation unless the team explicitly adopts a tracker or evidence location.
- Do not create `CONTEXT.md`, ADRs, codemaps, status logs, or new governance files without a concrete need and team approval.

## Requirement discipline

- Preserve the distinction between **explicit requirements**, **working inferences**, and **open questions** in `docs/requirements.md`.
- Reference requirement IDs in plans, tasks, tests, experiments, and handoffs.
- Add a verification method only when it can produce evidence; label unknown metrics or contracts as pending.
- Treat examples as examples, not universal rules, unless the organizers confirm them.
- The exact `4.0 mm` tread classification is unresolved because the stated threshold and the provided example disagree.

## Data and security

- Treat all RODI photographs, videos, annotations, vehicle information, and challenge test data as private by default.
- Keep secrets in untracked environment files; never place credentials or tokens in code, prompts, logs, screenshots, fixtures, or documentation.
- Do not send private material to third-party services until the team has explicit authorization from RODI or the organizers.
- Use synthetic or team-created non-sensitive samples whenever they are sufficient.
- Document every external API or service used, its purpose, and its data exposure before delivery.
- If authorization, licensing, or data ownership is unclear, stop that data transfer and record an open question.

## Collaboration contract

Before starting non-trivial work, define:

1. Objective and relevant requirement IDs.
2. Owner and file scope.
3. Inputs, dependencies, and forbidden areas.
4. Expected evidence and merge gate.
5. Privacy impact or external-service use.

During parallel work:

- Use one writer per shared file at a time.
- Prefer narrow tasks, short-lived branches, and separate worktrees for overlapping development.
- Do not overwrite another agent's or teammate's uncommitted changes.
- Keep integration owned by one person or agent for each merge window.
- Agents must return a handoff with changed files, verification performed, evidence, risks, and next action.
- Physical experiments and ground-truth capture require a human owner; agent parallelism cannot replace them.

See `docs/collaboration.md` for the human workflow and task template.

## Working method

1. Inspect relevant files and `git status` from inside WSL.
2. Read only the canonical documents needed for the task.
3. State assumptions and unresolved inputs before they affect the result.
4. Make the smallest scoped change that satisfies the task.
5. Verify links, requirement coverage, and consistency with repository state.
6. Report evidence and open questions; never claim unrun tests or unverified results.

For technical work in later phases, the verification order is: focused checks, diff review, security/privacy review when relevant, then integration evidence.

## Git rules

- Run Git inside WSL at `/home/orillad/HACKEPS/rodi`; accessing the repository through a Windows UNC path may trigger ownership warnings.
- Keep the shared integration branch deployable once implementation begins.
- Use short-lived branches named by purpose, for example `feature/...`, `experiment/...`, `fix/...`, or `docs/...`.
- Prefer small, reviewable changes and integrate frequently during the hackathon.
- Use Conventional Commit messages when humans choose to commit, for example `docs(requirements): record evaluator questions`.
- Never rewrite shared history or force-push a shared branch.
- Do not commit or push unless the user explicitly asks.

## ECC usage

ECC is enabled as the project-scoped Claude Code plugin. Use its smallest relevant component; do not load the full catalog or enable unrelated MCP servers, rules, or language-specific reviewers.

During this MVP phase, use the smallest applicable ECC guidance:

- `docs-governance`: route facts to one canonical owner and avoid duplicate artifacts.
- `context-and-decisions`: keep unresolved domain interpretations explicit and avoid empty context/ADR files.
- `team-agent-orchestration`: define owner, scope, evidence, and merge gate for parallel work.
- `git-workflow`: use short-lived, reviewable branches and clean handoffs.
- `tdd-guide` / `tdd-workflow`: protect endpoint and algorithm contracts with focused tests.
- `code-reviewer`, `python-reviewer`, and `typescript-reviewer`: review finished slices before integration.
- `security-reviewer`: review any external service or private-media flow before use.
- `doc-updater` and `agent-evaluator`: keep run instructions and handoffs accurate.

## Definition of done

- The requested slice works through its documented interface.
- Focused tests or explicit manual evidence cover the change.
- Mock responses remain clearly labelled and are not presented as algorithm results.
- Documentation and the shared JSON contract match the implementation.
- No private data or secrets were added.
- The handoff lists changed files, verification, and remaining questions.
