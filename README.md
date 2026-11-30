# Agent Optimizer

A local-first layer for AI coding agents. It turns vague requests into grounded task specs, selects only the repo context a task needs, hands work off between sessions, and checks "done" claims against recorded evidence. It does not replace your agent.

**Primary target:** Google Antigravity. **Secondary:** Claude Code.

Status: **Phases 0–1 built** (scaffold, `init`, `doctor`, `uninstall`, local SQLite state). Phases 2–6 are not started; those commands print "not yet implemented". Build the next phase with [prompts/antigravity-build-prompt.md](prompts/antigravity-build-prompt.md).

Try it in a git repo:

```bash
npm install && npm test
node /path/to/agent-optimizer/bin/agent-optimizer init      # shows changes, asks before writing
node /path/to/agent-optimizer/bin/agent-optimizer doctor
node /path/to/agent-optimizer/bin/agent-optimizer uninstall
```

## Documents

| File | What it is |
|---|---|
| [PLAN.md](PLAN.md) | Decisions, phases 0–6, working rules, risks |
| [MVP.md](MVP.md) | MVP scope, out-of-scope list, acceptance criteria A1–A18 |
| [docs/architecture.md](docs/architecture.md) | Modules, TaskSpec, context engine, state, adapters, security |
| [agent_optimizer_product_blueprint.pdf](agent_optimizer_product_blueprint.pdf) | Original product blueprint (v1.0) |
| [AGENTS.md](AGENTS.md) | Rules for Antigravity when working in this repo |
| [CLAUDE.md](CLAUDE.md) | Rules for Claude Code when working in this repo |
| [prompts/antigravity-build-prompt.md](prompts/antigravity-build-prompt.md) | Paste-ready build prompts, one per phase |
| `.agents/rules/` | Always-on Antigravity guardrails |
| `.agents/workflows/` | `/ao-compile`, `/ao-verify`, `/ao-handoff` |
| `.agents/skills/` | `ao-task-compiler`, `ao-context-select`, `ao-handoff-verify` |

## Build order

1. Open this folder in Antigravity.
2. Paste the Phase 0–1 prompt from `prompts/antigravity-build-prompt.md`.
3. When its checks pass, start a new session and paste the next phase.
4. After Phase 4, test the `/ao-*` workflows in a real Antigravity workspace and record results.

## Known limits (will be published with the MVP)

- Integration is instruction-based. The agent can ignore rules. `doctor` checks that the rules are present, not that the agent obeyed them.
- Token counts may be estimates unless the host exposes usage.
- Regex-based import parsing misses dynamic imports and some edge cases.
- Antigravity file locations and workflow format follow current docs and may change by version.
