## Agent Optimizer

This repo uses Agent Optimizer (installed by `agent-optimizer adapter claude-code`).

- Vague or multi-module request: compile it first with `agent-optimizer compile --request "<text>" --brief`, then follow the `ao-task-compiler` skill.
- Before saying a task is done: run `agent-optimizer verify --task <id>` and report only what it marks met.
- Verification commands go through `agent-optimizer record -- <command>`.
- End of a task or session: `agent-optimizer handoff --task <id>`.
- Methods: `.claude/skills/ao-*`.
