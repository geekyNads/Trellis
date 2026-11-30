# Supported integrations

Integration is instruction-based. Agent Optimizer writes rules, workflows and skills that your agent already reads. It cannot see or change your prompts, so an agent can ignore them. `agent-optimizer doctor` checks that the files are present, not that the agent followed them.

| Host | Install | Files written | Status |
|---|---|---|---|
| Google Antigravity | `agent-optimizer adapter antigravity` | `.agents/rules/agent-optimizer.md`, `.agents/workflows/ao-*.md`, `.agents/skills/ao-*/SKILL.md`, managed block in `AGENTS.md` | Files generated. Real-workspace check pending (MVP A17). Workflow format follows the Antigravity docs as of the build; re-verify on upgrade. |
| Claude Code | `agent-optimizer adapter claude-code` | `.claude/skills/ao-*/SKILL.md`, managed block in `CLAUDE.md` | Files generated. Real-session check pending (MVP A18). No hooks in the MVP. |
| VS Code, Cursor, others | Not supported | — | `doctor` reports these files if present and leaves them alone. |

## Limits
- No transparent interception of prompts or model calls.
- No hooks. Hook mode is post-MVP.
- No VS Code panel. Post-MVP.
- Managed blocks are edited only between their markers. Edits you make inside the markers are overwritten on reinstall.
