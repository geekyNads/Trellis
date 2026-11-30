# Benchmark methodology

Status: the harness and report are built. **No benchmark results exist yet.** Savings are not claimed until real runs are recorded here (MVP A16).

## Tasks

Six fixed tasks in [benchmark/tasks.json](../benchmark/tasks.json), two fixtures (`repo-empty`, `repo-existing-agent-files`). List them with `agent-optimizer benchmark tasks`.

## Arms

- **Baseline:** the agent with its normal workflow, no Agent Optimizer files installed.
- **Optimized:** the same agent after `agent-optimizer init` and `adapter <id>`, using `/ao-compile`, `record`, `/ao-verify`, `/ao-handoff`.

Use the same repo snapshot, model, model settings and task text for both arms. Repeat each run at least 3 times, because model output varies.

## Metrics

| Metric | Definition |
|---|---|
| Completion | `verify` reports complete (optimized) or the acceptance check passes (baseline) |
| Tokens | total input + output for the task, including Agent Optimizer's own calls. Mark each value `measured` (provider telemetry) or `estimated`. If neither exists, mark it `unmeasured`. |
| Retries | additional attempts after the first |

## Input format

`agent-optimizer benchmark report <results.json>` expects a JSON array:

```json
[
  { "task": "b1-add-subtract", "fixture": "repo-empty", "arm": "baseline", "completed": true,
    "tokens": 18234, "tokenSource": "measured", "retries": 1 }
]
```

## Report rules

- Median tokens and completion rate per arm, plus the token range.
- Savings = (baseline median − optimized median) ÷ baseline median.
- Savings are claimable only when the optimized completion rate is not lower than baseline **and** the token median fell.
- If tokens are not measured for an arm, the report says "not measured" and makes no savings claim.
- Report medians and ranges, not the best run.

## Manual checks (MVP A17, A18)

Record the following in this file once done, with tool versions:
- Antigravity: `/ao-compile`, `/ao-verify`, `/ao-handoff` run in a real workspace. Transcript or screenshot: _pending_.
- Claude Code: `compile`, `verify`, `handoff` run from a real session. Transcript or screenshot: _pending_.
