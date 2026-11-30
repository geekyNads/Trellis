# Agent Optimizer — MVP Contract

The MVP proves four things: install is simple, compiled tasks are grounded, a second session continues without re-explaining, and completion is checked against evidence.

## In scope

| Area | MVP behavior |
|---|---|
| CLI | `init`, `doctor`, `compile`, `context`, `handoff`, `record`, `verify`, `status`, `uninstall` |
| Adapters | **Antigravity** (primary), **Claude Code** (secondary). Both instruction-based. |
| Antigravity output | Managed block in `AGENTS.md`; `.agents/rules/agent-optimizer.md`; workflows `ao-compile`, `ao-handoff`, `ao-verify`; skills `ao-task-compiler`, `ao-context-select`, `ao-handoff-verify` |
| Claude Code output | Managed block in `CLAUDE.md`; optional mirror of the three skills under `.claude/skills/` |
| Compiler | Adaptive TaskSpec (1 model pass inside the agent's own session + deterministic checks) |
| Context | Git file list, path match, regex imports/symbols, recent diff, lexical rank, budget, secret exclusion |
| State | SQLite (`node:sqlite`) + markdown handoffs + project profile |
| Verification | Recorded command exit codes, git diff vs. claimed files, `unverified` label for unsupported claims |
| Safety | Diff-before-write, managed markers, backups, full uninstall |
| Metrics | Opt-in, local only. Labels every number `measured` or `estimated`. |

## Out of scope (do not build)

- VS Code / Cursor extensions and panels
- Transparent proxy, request interception, provider switching
- Separate model API calls or API keys for the optimizer
- Vector database, embeddings
- Tree-sitter parsing (regex is the MVP parser)
- Cloud sync, dashboards, team admin, billing
- Running multiple agents in parallel
- Auto-approving any shell command

## Acceptance criteria

Each row must pass before the MVP is called done. Each has a named test or manual script.

| # | Area | Acceptance test | How to check |
|---|---|---|---|
| A1 | Install | `npx agent-optimizer init` on a fresh fixture repo lists every file it will write, then writes only those after approval | Snapshot test of the plan output and the file tree after approval |
| A2 | Install | Init does not touch user text outside the managed markers; re-running init is a no-op | Fixture with pre-existing `AGENTS.md` and `CLAUDE.md`; diff before/after |
| A3 | Uninstall | `uninstall` restores the repo to its pre-init state (byte-identical, excluding `.agent-optimizer/` which is also removed) | Git-clean check on a fixture |
| A4 | Detection | Antigravity and Claude Code detected when their files exist; unknown agents reported, setup still succeeds | `doctor` on 3 fixtures |
| A5 | Compile | A vague request ("make the dashboard faster") yields a TaskSpec with goal, scope drawn from real paths, non-goals, acceptance criteria, and verification commands from `package.json` | 5 golden fixtures |
| A6 | Compile | A clarifying question is asked only when the gap changes implementation; otherwise it appears under `assumptions` | Fixture pairs (answerable vs. blocking) |
| A7 | Context | Bundle contains the file the task names and its direct importers/tests in top-k | Ranking test on a fixture repo |
| A8 | Context | No `.env*`, `*.pem`, `*.key`, gitignored file, or file containing a secret pattern ever appears in a bundle | Secret-fixture test (must fail closed) |
| A9 | Context | Bundle respects `maxContextItems` and `maxTokens`; each item has a reason string | Unit test |
| A10 | Handoff | `handoff` writes a session file with: task id, original request, final spec, files changed, commands run with exit codes, decisions, next steps, unresolved risks | Schema check on the markdown |
| A11 | Handoff | A second session, given only the handoff path, can list the next step without re-reading the original request | Manual script: 2 fixture sessions |
| A12 | Verify | If the agent reports "tests pass" but `record` shows exit code 1, `verify` marks the criterion **not met** | Unit test with fake evidence |
| A13 | Verify | Any claim with no evidence is labeled `unverified` in the output | Unit test |
| A14 | Safety | No command runs without the agent's own permission flow; the CLI itself only runs repo verification commands the user approved in `init` | Code review checklist + test that rejects unlisted commands |
| A15 | Privacy | No network call is made by default. `telemetry` is off. | Test with network disabled |
| A16 | Efficiency | Benchmark on 6 tasks × 2 fixtures: optimized run has lower median total tokens **and** completion rate not below baseline. If not, the report says so. | `scripts/benchmark` output committed |
| A17 | Antigravity | Generated rules, workflows and skills are loaded by Antigravity in a real workspace (manual check, recorded with version number) | Screenshot or transcript in `docs/benchmark-methodology.md` |
| A18 | Claude Code | Generated `CLAUDE.md` block is read by Claude Code in a real workspace (manual check, recorded with version) | Same as A17 |

## Release gates

Do not call the MVP ready until: A1–A16 pass in CI, A17 and A18 are recorded manually with versions, `docs/privacy.md` and `docs/supported-integrations.md` exist, and the known limits list below is in the README.

## Known limits to publish

- Integration is instruction-based. The agent may ignore rules. `doctor` checks that the block exists, not that the agent obeyed it.
- Token counts for Antigravity may be estimates unless the host exposes usage.
- Regex-based import parsing misses dynamic imports and some languages' edge cases.
- Antigravity workflow and rule file locations follow current docs and may change by product version.
