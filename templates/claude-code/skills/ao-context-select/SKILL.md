---
name: ao-context-select
description: Read an Agent Optimizer context bundle correctly and decide when to ask for more context. Use after agent-optimizer context runs, before editing files.
---

# ao-context-select

The bundle is a ranked list of paths with reasons, not file contents. You read the files yourself.

## Steps

1. Run `agent-optimizer context --task <id>`. Read the output: path, score, reason, token estimate.
2. Read the items in score order. Stop reading once you can state the change plan.
3. Treat `excluded:secret` and `excluded:ignored` entries as off-limits. Do not open them.
4. Before editing a file that is not in the bundle, run `agent-optimizer context --task <id> --request-more <path> --why "<reason>"`. Keep the reason specific (for example "test file for the changed function").
5. Keep a short list of files you actually read. Put it in the handoff.

## Do not
- Do not read the whole repo because the budget seems small. Ask for more with a reason.
- Do not trust a reason string over the file. If the file does not match the reason, say so.
- Do not paste bundle contents back into chat. Refer to paths.
