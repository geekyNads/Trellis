# Trellis (working name for agent-optimizer)

A local-first layer for AI coding agents. It turns vague requests into grounded task specs, selects only the repo context a task needs, hands work off between sessions, and checks "done" claims against recorded evidence. It does not replace your agent.

**Primary target:** Google Antigravity. **Secondary:** Claude Code.

Status: all six phases are built and tested locally (41 tests). Not yet run inside Antigravity or Claude Code, and no benchmark runs exist yet. See [MVP.md](MVP.md) for the criteria still pending (A16–A18).

## Commands

```bash
npm install && npm test

agent-optimizer init                       # shows changes, asks before writing
agent-optimizer adapter antigravity        # rules, workflows, skills under .agents/
agent-optimizer adapter claude-code        # skills under .claude/, block in CLAUDE.md
agent-optimizer doctor                     # read-only health check

agent-optimizer compile --request "make the dashboard faster" --brief   # JSON brief
agent-optimizer compile --spec .agent-optimizer/tmp/spec-<id>.json      # validate and save
agent-optimizer context --task <id>        # ranked bundle with reasons
agent-optimizer record --task <id> -- npm test                          # run an allowed command
agent-optimizer verify --task <id>         # exit 0 only if every criterion is met
agent-optimizer handoff --task <id>        # sessions/session-<id>.md
agent-optimizer status
agent-optimizer benchmark tasks
agent-optimizer benchmark report results.json --out report.md
agent-optimizer uninstall                  # removes what we created; restores what we changed
```

Commands that take `--yes` skip the confirmation prompt. Without it, the CLI shows the plan and refuses unless you run it in a terminal and confirm.

## Documents

| File | What it is |
|---|---|
| [PLAN.md](PLAN.md) | Decisions, phases, working rules |
| [MVP.md](MVP.md) | Scope and acceptance criteria A1–A18 |
| [docs/architecture.md](docs/architecture.md) | Modules, TaskSpec, context engine, state, adapters |
| [docs/privacy.md](docs/privacy.md) | What is read, written, and never read |
| [docs/supported-integrations.md](docs/supported-integrations.md) | Hosts, files written, limits |
| [docs/benchmark-methodology.md](docs/benchmark-methodology.md) | How savings are measured and when they can be claimed |
| [prompts/antigravity-build-prompt.md](prompts/antigravity-build-prompt.md) | Build prompts used to create this project |
| [agent_optimizer_product_blueprint.pdf](agent_optimizer_product_blueprint.pdf) | Original blueprint |

## Layout

- `src/core/`: everything the CLI needs. No adapter or IDE imports (a test enforces this).
- `src/adapters/`: Antigravity and Claude Code installers. Templates ship from `templates/`.
- `src/cli/`: command routing and prompts.
- `benchmark/tasks.json`: the six fixed benchmark tasks.
- `test/`: unit and end-to-end tests, with fixture repos and golden TaskSpecs.

## Known limits

- Integration is instruction-based. The agent can ignore rules. `doctor` checks that the rules are present, not that the agent obeyed them.
- Token counts may be estimates unless the host exposes usage.
- Regex-based import parsing misses dynamic imports and some edge cases.
- Antigravity file locations and workflow format follow the docs as of the build and may change by version.
