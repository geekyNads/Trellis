# Agent Optimizer — Build Plan

Source of truth for scope: `agent_optimizer_product_blueprint.pdf` (v1.0, 30 Nov 2026).
Architecture: [docs/architecture.md](docs/architecture.md). MVP contract: [MVP.md](MVP.md).

## Goal

A one-command, local-first CLI (plus later an IDE panel) that makes an existing AI coding agent better at a task: compile a vague request into a grounded task spec, select only relevant repo context, keep a durable session handoff, and verify claims against git and test output.

We do **not** replace the agent. Antigravity (or Claude Code) still writes the code and runs the tools.

## Decisions taken (change them here, not in code)

| # | Decision | Why |
|---|---|---|
| D1 | Primary target: **Google Antigravity**. Secondary: **Claude Code**. | You asked for Antigravity; Claude Code is the second adapter the blueprint names. Both are file-based, so no fragile interception. |
| D2 | Integration = **files the agent already reads** (`AGENTS.md`, `.agents/rules`, `.agents/workflows`, `.agents/skills`, `CLAUDE.md`). | Blueprint: "do not claim transparent interception". Instruction-based only. |
| D3 | TypeScript + Node CLI. Core has **no IDE imports**. | Blueprint section 11 and Appendix B. |
| D4 | State in **SQLite via `node:sqlite`** (built into Node 22.13+). Fallback: `better-sqlite3` only if node:sqlite is unavailable. | Ponytail rule: stdlib before a dependency. No native build step for users. |
| D5 | Context selection = **git + path + regex import/symbol search + lexical rank**. No vector DB, no tree-sitter in MVP. | Blueprint: vector DB not mandatory; add only after evaluation. |
| D6 | Task compilation = **one structured model pass** in the agent's own session (via skill), plus deterministic checks. No separate API key. | Blueprint: no separate model, no ten rewrite passes. |
| D7 | No VS Code extension in the MVP. | Blueprint: panel comes after the workflow is useful without it. |
| D8 | Package/command name `agent-optimizer` is a placeholder. | Check npm and trademark before publish. |

## Phases

Each phase ends with a demo command and a check. Do not start a phase until the previous check passes.

### Phase 0 — Scaffold (½ day)
- `package.json`, TypeScript, Vitest, `bin/agent-optimizer`.
- Folder layout from blueprint Appendix B (trimmed: see architecture doc).
- **Check:** `npm test` runs one passing test; `agent-optimizer --help` prints.

### Phase 1 — Init, detection, state (week 1)
- `init`: detect git root, languages, package scripts, existing `AGENTS.md` / `CLAUDE.md`. Read-only until approved. Show a diff of every file it will write. Create `.agent-optimizer/` with `config.json` and `state.db`.
- `doctor`: report detected agents and missing capabilities. Never fail setup on an unknown agent.
- `uninstall`: remove only files it created (tracked in a manifest), restore backups.
- **Check:** init on a fixture repo writes only listed files; uninstall leaves repo byte-identical to before init.

### Phase 2 — Compiler (week 2)
- `compile "<request>"` → `TaskSpec` JSON per [architecture §5](docs/architecture.md). Adaptive: small tasks get intent + scope + verification only.
- Ambiguity rule: at most one clarifying question, only when the gap would change the implementation. Otherwise record an assumption.
- Deterministic checks: scope paths exist, verification commands exist in `package.json`, acceptance criteria are non-empty.
- **Check:** golden-file tests on 5 fixture requests (vague feature, rename, bugfix, perf, UI).

### Phase 3 — Context engine (week 3)
- Candidate sources: `git ls-files` minus ignores, path match on task terms, import graph (regex per language), symbol grep, `git diff` of recent changes.
- Ranker: lexical score + structural boost (imported by a candidate, or is a test for a candidate).
- Exclusions: `.env*`, keys, `*.pem`, anything in `.gitignore`, lockfiles, build output, binaries. Secret pattern scan on each file before it enters a bundle.
- Budget: `maxContextItems` (default 24) and `maxTokens` (estimate: chars/4). Logs why each item was chosen.
- **Check:** secret fixture never appears in bundle; ignored paths never appear; top-k contains the file the test names.

### Phase 4 — Adapters + handoff (week 4)
- `adapter antigravity`: writes `AGENTS.md` section (managed block between markers), `.agents/rules/agent-optimizer.md`, `.agents/workflows/ao-*.md`, `.agents/skills/ao-*/SKILL.md`.
- `adapter claude-code`: managed block in `CLAUDE.md` + `.claude/skills/` mirror (optional).
- Managed blocks use markers `<!-- agent-optimizer:start -->` / `:end`. User text outside them is never touched.
- `handoff`: writes `.agent-optimizer/sessions/session-<id>.md` from state and evidence.
- **Check:** re-running `init` is idempotent; user text outside markers survives byte-for-byte.

### Phase 5 — Verification (week 5)
- `record <cmd>`: runs a repo-defined verification command, stores exit code and truncated output (secrets redacted).
- `verify <task-id>`: compares acceptance criteria to evidence: git status vs. claimed files, exit codes, test output. Claims without evidence are labeled `unverified`.
- Task states per blueprint §9: Draft, Clarifying, Ready, Running, Verifying, Blocked, Completed, Cancelled.
- **Check:** a task whose agent claims "tests pass" but exit code is 1 is reported as not verified.

### Phase 6 — Benchmark and beta (week 6)
- 6 fixed tasks on 2 fixture repos. Run baseline vs. optimized. Record tokens where the agent exposes them; otherwise label `estimated`.
- Report median and spread, completion rate, retry count. Savings are only claimed when completion rate does not drop.
- Docs: README, privacy.md, supported-integrations.md, benchmark-methodology.md, uninstall guide.
- **Check:** benchmark script reproduces the report from raw task results.

## Working rules for whoever builds this

- One phase at a time. Open a PR per phase.
- Keep the core free of Antigravity/Claude imports. Adapters import core, never the reverse.
- Lazy first: stdlib, then existing deps, then new code. Note each skipped feature in the PR description with the phase it belongs to.
- Every write to a user file goes through the diff-and-approve path.

## Out of scope for this plan

Parallel multi-agent runs, cloud dashboard, team admin, provider switching, transparent proxy, vector DB, VS Code panel (post-MVP), Cursor adapter (post-MVP).

## Risks to watch

- Antigravity's workflow file format and rule loading can change between versions. Phase 4 must include a version note and a compatibility test.
- Compiler output may be verbose. Keep the TaskSpec schema small and enforce it in code, not by asking the model nicely.
- If the agent ignores the rules file, the product silently does nothing useful. `doctor` must check that the managed block exists and say so.
