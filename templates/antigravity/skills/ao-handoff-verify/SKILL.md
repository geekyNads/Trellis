---
name: ao-handoff-verify
description: Write and check an Agent Optimizer session handoff, and label every claim as verified or unverified. Use at a task boundary, before ending a session, or when /ao-verify or /ao-handoff runs.
---

# ao-handoff-verify

A handoff is a working summary, not proof. Every claim needs an evidence line or it is `unverified`.

## Required sections (in this order)

```
TASK: <id> — <one-line title>
STATUS: <draft | clarifying | ready | running | verifying | blocked | completed | cancelled>
GOAL: <from the TaskSpec>

VERIFIED:
- <claim> — evidence: <command + exit code, or diff path>

UNVERIFIED:
- <claim> — what would verify it

FILES CHANGED:
- <path> — <what changed, one line>

FILES READ (context):
- <path>

DECISIONS:
- <decision> — <reason> (appended to decisions.md)

NEXT:
1. <step>  (depends on: <step or none>)

RISKS:
- <risk>
```

## Rules
- `VERIFIED` only holds items with a recorded exit code or a git diff line. Anything else goes under `UNVERIFIED`.
- `FILES CHANGED` comes from `git status`, not memory. Copy the paths exactly.
- `STATUS: completed` only if `agent-optimizer verify` reports every criterion `met`.
- Keep it under one screen. Do not repeat the original request in full.
- If a previous handoff has a claim this session disproved, move it out of `VERIFIED` and say why.
