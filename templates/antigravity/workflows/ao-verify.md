---
description: Check a task's acceptance criteria against recorded evidence before calling it done.
---

# /ao-verify

1. Find the active task id with `agent-optimizer status`.
2. For each verification command in the TaskSpec, run it through `agent-optimizer record -- <command>` if not already recorded after the last change.
3. Run `agent-optimizer verify --task <id>`.
4. Report per criterion: `met`, `not met` or `unverified`, with the evidence line (command and exit code, or diff path).
5. Do not mark anything `met` yourself. If the CLI says `unverified`, say so and say what would verify it.
6. If any criterion is `not met` or `unverified`, leave the task in `verifying` and list the remaining work.
