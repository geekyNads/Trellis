## Agent Optimizer

This repo uses Agent Optimizer (installed by `agent-optimizer adapter antigravity`).

- Vague or multi-module request: run `/ao-compile` first.
- Before saying a task is done: run `/ao-verify`. Report only what it marks met.
- End of a task or session: run `/ao-handoff`.
- Verification commands go through `agent-optimizer record -- <command>`.
- Rules: `.agents/rules/agent-optimizer.md`. Methods: `.agents/skills/ao-*`.
