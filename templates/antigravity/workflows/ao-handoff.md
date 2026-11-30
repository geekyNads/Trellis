---
description: Write a session handoff so the next session continues without re-explaining verified progress.
---

# /ao-handoff

1. Load the `ao-handoff-verify` skill.
2. Run `agent-optimizer handoff --task <id>` to create `.agent-optimizer/sessions/session-<id>.md` from recorded state.
3. Open that file. Add only: decisions made this session (with reasons), open questions, and next steps in dependency order. Do not add claims that have no evidence line.
4. Run `agent-optimizer handoff --check <path>` to confirm the required sections exist.
5. Tell the developer the handoff path and the first next step.
