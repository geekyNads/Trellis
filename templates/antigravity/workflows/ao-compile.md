---
description: Compile a vague request into a grounded, verifiable task spec with Agent Optimizer.
---

# /ao-compile

Input: the developer's request, in their words. Use the request as the `request` field verbatim.

1. Run `agent-optimizer compile --request "<request>" --brief` and read the JSON brief (repo facts, package scripts, candidate files).
2. Load the `ao-task-compiler` skill and follow it. Produce one TaskSpec.
3. Save the spec to `.agent-optimizer/tmp/spec.json`, then run `agent-optimizer compile --spec .agent-optimizer/tmp/spec.json`.
4. If the CLI reports validation errors, fix them once and resubmit.
5. If the spec has `clarifyingQuestion`, ask the developer that one question and stop. Otherwise continue.
6. Run `agent-optimizer context --task <id>`. Read the files it lists. Ask for more only with a stated reason.
7. Report to the developer: goal, scope, assumptions, acceptance criteria, verification commands, task id. Keep it short.
