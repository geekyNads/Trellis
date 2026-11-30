# Trellis (working name for agent-optimizer)

A local-first layer for AI coding agents. It turns vague requests into grounded task specs, selects only the repo context a task needs, hands work off between sessions, and checks "done" claims against recorded evidence. It does not replace your agent.

**Primary target:** Google Antigravity. **Secondary:** Claude Code.

Status: all six phases are built and tested locally (43 tests). Not yet run inside Antigravity or Claude Code, and no benchmark runs exist yet. See [MVP.md](MVP.md) for the criteria still pending (A16–A18).

## Contents

- [Requirements](#requirements)
- [Install](#install)
- [Use it in a repo](#use-it-in-a-repo)
- [Use it with Antigravity](#use-it-with-antigravity)
- [Command reference](#command-reference)
- [Uninstall](#uninstall)
- [Open the console (GUI)](#open-the-console-gui)
- [Documents](#documents)
- [Known limits](#known-limits)

## Requirements

- **Node.js 22.13 or newer** (uses the built-in `node:sqlite`; tested on Node 26). Check with `node --version`.
- **npm** (ships with Node).
- **git.** Agent Optimizer only works inside a git repository.

## Install

### 1. Get the code

```bash
git clone https://github.com/geekyNads/Trellis.git
cd Trellis
git checkout phases-2-6   # until PR #3 is merged; after that, stay on main
```

### 2. Install dependencies and build

```bash
npm install
npm run build             # compiles src/ to dist/; the CLI needs this
npm test                  # optional: builds again and runs the 43 tests
```

### 3. Put `agent-optimizer` on your PATH

```bash
npm link                  # creates a global `agent-optimizer` command from this folder
agent-optimizer --help
```

`npm link` makes a global symlink to this folder. To remove it later, run `npm unlink -g agent-optimizer`.

If you would rather not link, call the script directly from anywhere:

```bash
node /full/path/to/Trellis/bin/agent-optimizer --help
```

## Use it in a repo

Run these inside the git repository you want the agent to use.

```bash
cd ~/code/my-project

agent-optimizer init                 # shows every file it will create, asks [y/N]
agent-optimizer adapter antigravity  # installs rules, workflows and skills for Antigravity
agent-optimizer adapter claude-code  # or for Claude Code (skills + a block in CLAUDE.md)
agent-optimizer doctor               # read-only health check
```

Every write is shown first. Nothing is written until you confirm. In a script or CI, pass `--yes` to skip the prompt; without a terminal and without `--yes`, the command refuses and changes nothing.

What `init` creates: `.agent-optimizer/` (settings, a SQLite database, the manifest) and a block in `.gitignore` that keeps the database, sessions and logs out of git.

`init` does not touch Antigravity or Claude Code. Only `adapter` writes the agent files, into the project folder. The agent sees them only when that project is open as its workspace.

## Use it with Antigravity

Two lines: it turns vague requests into grounded task specs and checks "done" claims against recorded test results, all on your machine. The Antigravity part is not yet verified in the running app.

```bash
cd ~/code/my-project
agent-optimizer init --yes
agent-optimizer adapter antigravity --yes
agent-optimizer doctor
```

Then open the project folder as the Antigravity workspace and, in the agent chat, type:

```
/ao-compile Fix add so it returns the correct result when an argument is negative
```

The agent should run `compile`, `context`, edit the code, then `record -- npm test`, `verify` and `handoff`. If it doesn't run the CLI itself, run those commands yourself in the project folder.

### Try it on a sample project

This project has one bug and one failing test, so it covers the whole loop.

```bash
mkdir -p ~/ao-sample/src ~/ao-sample/test && cd ~/ao-sample
git init -q
cat > package.json <<'EOF'
{
  "name": "ao-sample",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF
cat > src/math.js <<'EOF'
// Bug: wrong result when an argument is negative.
export function add(a, b) {
  return Math.abs(a) + b;
}
EOF
cat > test/math.test.js <<'EOF'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { add } from '../src/math.js';

test('adds positives', () => assert.equal(add(2, 3), 5));
test('adds a negative', () => assert.equal(add(-2, 3), 1));
EOF
cat > .env <<'EOF'
FAKE_PASSWORD=not-a-real-secret
EOF
git add -A && git -c user.email=you@example.com -c user.name=you commit -qm "sample"
npm test   # the "adds a negative" test should fail
```

Then install the rules and run the task as above.

| Check | Pass looks like |
|---|---|
| Rules loaded | Antigravity's agent follows `AGENTS.md` and responds to `/ao-compile` |
| Brief | `compile --brief` prints JSON with a `taskId` |
| Context | `context` lists `src/math.js` and `test/math.test.js`, and not `.env` |
| Recording | `record -- npm test` exits 0 after the fix |
| Verify | `verify` exits 0 and the task shows `completed` |
| Handoff | `sessions/session-<id>.md` exists with all required sections |
| Refusal | `record -- rm -rf .` is refused with "command not allowed" |

Run the refusal check yourself:

```bash
agent-optimizer record -- rm -rf .
```

If it runs anything, stop and report it as a bug.

### A typical task

```bash
# 1. Ask for a brief. This creates a draft task and prints JSON the agent reads.
agent-optimizer compile --request "rename add to sum everywhere" --brief

# 2. The agent writes a TaskSpec to the path in the brief, then you validate it.
agent-optimizer compile --spec .agent-optimizer/tmp/spec-<id>.json

# 3. Get the files worth reading, with the reason for each.
agent-optimizer context --task <id>

# 4. Run a verification command. Only package.json scripts and config-allowed commands run.
agent-optimizer record --task <id> -- npm test

# 5. Check the acceptance criteria against recorded evidence.
agent-optimizer verify --task <id>

# 6. Write the handoff for the next session.
agent-optimizer handoff --task <id>
```

## Command reference

| Command | What it does |
|---|---|
| `init [--yes]` | Creates `.agent-optimizer/` and the `.gitignore` block. Shows the plan first. |
| `adapter <antigravity\|claude-code> [--yes]` | Installs that host's rules, workflows and skills. Shows the plan first. |
| `doctor` | Read-only report: git, config, database, manifest, installed adapters. |
| `compile --request "<text>" --brief` | Prints a JSON brief: detected languages, scripts, allowed commands, candidate files, and the spec path to write to. Creates a draft task. |
| `compile --spec <path>` | Validates a TaskSpec and saves it. Exit 1 with reasons if invalid. The agent cannot set `completed`. |
| `context [--task <id>]` | Prints a ranked bundle with a reason for each file. Excluded files (secrets, binaries, lockfiles) are listed but never read. |
| `context --task <id> --request-more <path> --why "<reason>"` | Records why the agent needs a file outside the bundle. |
| `record [--task <id>] -- <command>` | Runs an allowed command and stores its exit code. Refuses anything not in `package.json` or `allowedVerificationCommands`. |
| `verify [--task <id>]` | Prints met, not met or unverified for each criterion. Exit 0 only when all are met. |
| `handoff [--task <id>]` | Writes `.agent-optimizer/sessions/session-<id>.md`. Unverified claims are listed separately. |
| `handoff --check <path>` | Checks that a handoff has every required section in order. |
| `status` | Lists tasks and their states. |
| `benchmark tasks` | Lists the six fixed benchmark tasks. |
| `benchmark report <results.json> [--out file]` | Builds a report from raw runs. Claims savings only when completion holds. |
| `uninstall [--yes]` | Removes what Agent Optimizer created, restores files it changed, and removes `.agent-optimizer/`. Shows the plan first. |

## Uninstall

```bash
cd ~/code/my-project
agent-optimizer uninstall            # shows the plan, asks [y/N]
```

Your own files are kept. `AGENTS.md`, `CLAUDE.md` and `.gitignore` lose only the managed block. If you ran `npm link`, remove the global command with `npm unlink -g agent-optimizer` from the Trellis folder.

## Open the console (GUI)

The console is a local web page that runs the real CLI in temporary copies of test fixtures and shows what happens while it runs. It never touches a repository you care about.

```bash
cd Trellis
node ui/server.mjs
```

Open **http://127.0.0.1:4173** in your browser. To use another port:

```bash
PORT=5000 node ui/server.mjs
```

Stop the server with `Ctrl+C`.

### What you see

- **Buttons.** `run: happy path` brief, spec, context, adapter, record, verify, handoff, status. `run: safety` a secrets repo, showing secret files excluded and disallowed commands refused. `run: test suite` runs `npm test` for this project. `clear` empties the output.
- **pipeline.** Each step with a status: `[ok]` passed, `[!!!]` failed, `[~~]` running.
- **live output.** Commands and their output as they happen, with stderr in amber.
- **sandbox tree.** The temporary repo's files, updating after each step.
- **state.db.** The tasks, evidence and context rows the CLI writes.
- **test suite.** The result of `npm test`, with a pass or fail line.

The scripted "stand-in agent" writes the TaskSpec in the happy path. The console labels it as a stand-in, because no real coding agent is involved.

### Screenshots

Idle, before any run:

![Console before any run](docs/screenshots/console-idle.jpg)

After the happy path. Every step passes except `verify`, which is correct: the fixture has no test files, so `npm test` exits 0 having run zero tests. Trellis reports that as `unverified`, not `met`, and the task stays in verifying.

![Console after the happy path](docs/screenshots/console-happy-path.jpg)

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
- `ui/`: the local console. Zero dependencies; not part of the CLI build.
- `benchmark/tasks.json`: the six fixed benchmark tasks.
- `test/`: unit and end-to-end tests, with fixture repos and golden TaskSpecs.

## Known limits

- Integration is instruction-based. The agent can ignore rules. `doctor` checks that the rules are present, not that the agent obeyed them.
- Token counts may be estimates unless the host exposes usage.
- Regex-based import parsing misses dynamic imports and some edge cases.
- Antigravity file locations and workflow format follow the docs as of the build and may change by version.
