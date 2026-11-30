# Architecture — Agent Optimizer

Read [PLAN.md](../PLAN.md) for decisions and phases, and [MVP.md](../MVP.md) for acceptance criteria. This doc is the technical shape.

## 1. Shape of the system

```
 Developer
    │  types a request in Antigravity / Claude Code (normal chat)
    ▼
 Antigravity / Claude Code  ──reads──►  AGENTS.md, .agents/rules, .agents/workflows, .agents/skills
    │                                   (or CLAUDE.md, .claude/skills for Claude Code)
    │  runs ao-* workflow or skill
    ▼
 agent-optimizer CLI  (shell commands the agent runs, with its normal permission prompts)
    │
    ├── core/context   git + paths + regex imports/symbols → ranked, budgeted bundle
    ├── core/memory    .agent-optimizer/state.db + project-profile.md + decisions.md
    ├── core/tasks     TaskSpec, lifecycle, requirements
    ├── core/verify    records command exit codes, git diff vs. claims
    └── adapters/*     write and check the instruction files each host reads
    │
    ▼
 Existing agent edits code and runs tests  →  agent-optimizer record / verify  →  handoff
```

The CLI is the only thing we ship that runs code. The model work happens inside the developer's existing agent session, driven by a skill. There is no separate model call and no API key in the MVP.

## 2. Repository layout

Trimmed from blueprint Appendix B to what the MVP needs:

```
agent-optimizer/
├── package.json
├── tsconfig.json
├── bin/agent-optimizer              # CLI entry
├── src/
│   ├── core/                        # NO imports from adapters/ or any IDE
│   │   ├── config.ts                # read/write .agent-optimizer/config.json
│   │   ├── detect.ts                # repo root, languages, package scripts, existing agent files
│   │   ├── task-spec.ts             # TaskSpec type + validator (§5)
│   │   ├── compile.ts               # deterministic checks around the agent's compile pass
│   │   ├── context/
│   │   │   ├── candidates.ts        # git ls-files, path match, imports, symbols, recent diff
│   │   │   ├── rank.ts              # lexical + structural score
│   │   │   ├── exclude.ts           # ignores, secret patterns, binary/lockfile rules
│   │   │   └── bundle.ts            # budget + reasons
│   │   ├── memory/
│   │   │   ├── db.ts                # node:sqlite schema + migrations (§7)
│   │   │   ├── profile.ts           # project-profile.md writer (verified facts only)
│   │   │   └── decisions.ts         # append-only decisions.md
│   │   ├── verify.ts                # record + verify, criterion status
│   │   ├── redact.ts                # secret redaction for logs and handoffs
│   │   └── manifest.ts              # list of files we created, for uninstall
│   ├── adapters/
│   │   ├── types.ts                 # AgentAdapter + AdapterCapabilities (§4)
│   │   ├── antigravity/
│   │   │   ├── index.ts
│   │   │   ├── templates/           # rule, workflows, skills (markdown, shipped as assets)
│   │   │   └── check.ts             # doctor checks for this host
│   │   └── claude-code/
│   │       ├── index.ts
│   │       └── templates/
│   ├── cli/
│   │   ├── index.ts                 # command dispatch
│   │   ├── commands/                # init, doctor, compile, context, handoff, record, verify, status, uninstall
│   │   └── diff.ts                  # show planned file changes, ask approval
├── test/
│   ├── fixtures/                    # sample repos (see §12)
│   ├── golden/                      # expected TaskSpec outputs
│   └── *.test.ts
├── scripts/benchmark/
└── docs/
```

Dependency rule: `adapters/*` → `core/*`. `core/*` never imports `adapters/*`. A grep check in CI enforces this.

## 3. Lifecycle of one task

1. Developer asks in the agent: "make the dashboard faster". Agent runs the `ao-compile` workflow.
2. Workflow calls `agent-optimizer compile --request "..."`. CLI runs deterministic inspection (repo facts, package scripts, file candidates) and prints a **compile brief** (JSON). The agent does the one semantic pass using the `ao-task-compiler` skill and writes the TaskSpec back with `agent-optimizer compile --spec <file>`.
3. CLI validates the spec (§5). If there is one blocking question, the agent asks the developer once. Otherwise the task moves to `ready`.
4. Agent runs `agent-optimizer context --task <id>` to get a bundle. The bundle lists files and reasons. The agent reads those files first; asking for more is logged.
5. Agent implements. It calls `agent-optimizer record -- <cmd>` for each verification command it runs.
6. Agent runs `ao-verify`. CLI compares acceptance criteria to recorded evidence and `git status`. Output per criterion: `met`, `not met`, or `unverified`.
7. At a task boundary, `ao-handoff` writes `session-<id>.md`. The next session starts from that file.

## 4. Adapter contract

```ts
type AdapterCapabilities = {
  canReceivePrompt: boolean;     // false for both MVP adapters: they cannot see the prompt
  canInjectContext: boolean;     // true via rules + workflow output, instruction-based
  canRunPreTaskHook: boolean;    // false in MVP
  canRunPostTaskHook: boolean;   // false in MVP
  canExposeMcpTools: boolean;    // false in MVP (post-MVP option)
  canReadUsage: boolean;         // false unless host exposes it
  canReportExecutionEvidence: boolean; // true: agent calls `record`
};

interface AgentAdapter {
  id: 'antigravity' | 'claude-code';
  detect(root: string): Promise<boolean>;
  capabilities(): AdapterCapabilities;
  plan(root: string, opts: InstallOptions): Promise<FileChange[]>;  // no writes
  apply(changes: FileChange[]): Promise<void>;                      // after approval, with backups
  check(root: string): Promise<CheckResult[]>;                      // doctor
  remove(root: string): Promise<void>;                              // uninstall
}
```

`plan` returns the exact list of files and the exact managed block text. `apply` runs only after the developer approves that list. Nothing is written during detection.

## 5. TaskSpec

The compiler's only output. Small, and enforced in code.

```ts
type TaskSpec = {
  id: string;                    // task-<yyyymmdd>-<4 hex>
  request: string;               // verbatim user text
  goal: string;                  // one sentence, outcome not method
  scope: string[];               // repo-relative paths or globs; each must exist or be marked "new:"
  nonGoals: string[];
  constraints: string[];         // e.g. "preserve API contract X"
  assumptions: string[];         // things inferred; shown to the developer
  clarifyingQuestion?: string;   // only when a gap would change implementation; max one
  requirements: string[];
  acceptanceCriteria: Criterion[];
  verificationCommands: string[]; // must match a package.json script or an approved command
  risk: 'low' | 'medium' | 'high';
  state: 'draft' | 'clarifying' | 'ready' | 'running' | 'verifying' | 'blocked' | 'completed' | 'cancelled';
};

type Criterion = { id: string; text: string; evidence: 'test' | 'build' | 'lint' | 'diff' | 'manual' };
```

Validation (code, not prompt):
- `goal` non-empty, at most 200 chars.
- Every `scope` item exists in the repo, or is marked `new:`.
- Every `verificationCommands` item matches a `package.json` script or an entry the developer approved in `config.json`.
- At least one `acceptanceCriteria` entry. Each `evidence` value is one of the allowed kinds.
- `clarifyingQuestion` present only when `state` is `clarifying`.

Adaptive depth: `risk: low` tasks (rename, typo, single-file fix) may leave `nonGoals` and `constraints` empty; the validator accepts that.

## 6. Context engine

Pipeline, in order:

1. **Candidates.** `git ls-files` (respects `.gitignore`), then:
   - path tokens from the task text and `scope` matched against paths;
   - files whose symbol names (regex `export (function|class|const) X`, `def X`, `func X`) match task terms;
   - files that import or are imported by a top candidate (regex on `import ... from`, `require(`, `from x import`, `use x`);
   - tests whose name contains a candidate's basename;
   - files in `git diff` against the default branch.
2. **Exclude.** Before any content is read: `.env*`, `*.pem`, `*.key`, `id_*`, `credentials*`, `secrets*`, lockfiles, `dist/`, `build/`, `node_modules/`, binaries (null byte in first 8 KB), files over 200 KB.
   After reading: a secret pattern scan (AWS key, GitHub token, private-key header, generic `password=` / `api_key=` assignments). A matching file is dropped and logged as `excluded:secret`. It is never included, never redacted-and-included.
3. **Rank.** Score = lexical overlap of task terms with path and symbol names, plus boosts for direct scope match, direct import relation, tests of a candidate, and recent diff. Ties broken by shorter path.
4. **Budget.** Reserve space for the project profile and the TaskSpec first. Then top-ranked files until `maxContextItems` (default 24) or `maxTokens` (default 12 000, estimate = chars ÷ 4). History is dropped first.
5. **Record.** Each included item: path, score, reason string (for example "in scope; imported by src/dashboard.ts"), token estimate. Stored in `context_items` (§7).

The bundle is a list of paths and reasons. The agent reads the contents with its own file tools. This keeps the bundle small and keeps the agent in control of what it reads.

## 7. Local state

Location: `.agent-optimizer/` at repo root. `init` proposes adding its private files to `.gitignore`; the developer approves.

```
.agent-optimizer/
├── config.json        # shareable: policy, budgets, adapters, privacy
├── state.db           # SQLite, gitignored
├── project-profile.md # verified facts only; shareable if the team wants it
├── decisions.md       # append-only; shareable if the team wants it
├── tasks/task-<id>.json
├── sessions/session-<id>.md   # gitignored by default
├── cache/file-index.json
├── logs/diagnostics.log       # redacted; gitignored
├── backups/           # pre-change copies of user files; gitignored
└── manifest.json      # every file we created or changed, with backup path
```

SQLite tables (`node:sqlite`):

```sql
CREATE TABLE tasks (id TEXT PRIMARY KEY, request TEXT, spec_json TEXT, state TEXT, created_at TEXT, updated_at TEXT);
CREATE TABLE context_items (task_id TEXT, path TEXT, score REAL, reason TEXT, tokens INTEGER, PRIMARY KEY (task_id, path));
CREATE TABLE evidence (id INTEGER PRIMARY KEY, task_id TEXT, kind TEXT, command TEXT, exit_code INTEGER, output_excerpt TEXT, created_at TEXT);
CREATE TABLE decisions (id INTEGER PRIMARY KEY, statement TEXT, rationale TEXT, source TEXT, created_at TEXT);
CREATE TABLE metrics (id INTEGER PRIMARY KEY, task_id TEXT, name TEXT, value REAL, source TEXT CHECK (source IN ('measured','estimated')), created_at TEXT);
```

Migrations: a `schema_version` pragma. Version 1 is the set above.

Memory rules:
- `project-profile.md` is rewritten only from facts that `doctor` or `detect` verified in this run.
- `decisions.md` is append-only. A correction is a new entry that references the old id.
- Sessions are written at a task boundary only, never mid-task.

## 8. Antigravity adapter (primary)

Antigravity loads rules from `AGENTS.md` or `GEMINI.md` in the workspace and up to the repository root, and from `.agents/rules/*.md`. Skills live in `.agents/skills/<name>/SKILL.md`. Workflows are user-triggered and live in `.agents/workflows/`. The adapter writes:

| File | Purpose | Loaded as |
|---|---|---|
| `AGENTS.md` (managed block) | What the optimizer is, when to use the `ao-*` workflows, hard rules (verify before claiming done; never read secrets) | Root rules file |
| `.agents/rules/agent-optimizer.md` | Always-on guardrails: use `agent-optimizer context` before editing outside scope; record every verification command | Passive rule |
| `.agents/workflows/ao-compile.md` | `/ao-compile`: compile a request into a TaskSpec | Workflow (slash command) |
| `.agents/workflows/ao-handoff.md` | `/ao-handoff`: write the session handoff | Workflow |
| `.agents/workflows/ao-verify.md` | `/ao-verify`: check acceptance criteria against evidence | Workflow |
| `.agents/skills/ao-task-compiler/SKILL.md` | The compile method: the semantic pass, output format, one-question rule | Skill, loaded on demand |
| `.agents/skills/ao-context-select/SKILL.md` | How to read a bundle and when to ask for more | Skill |
| `.agents/skills/ao-handoff-verify/SKILL.md` | How to write a handoff and label unverified claims | Skill |

Rules for this adapter:
- Only top-level `.md` files in `.agents/rules/` are loaded. No nested rule folders.
- Workflow and skill frontmatter follows current Antigravity docs. `doctor` checks the expected frontmatter is present. `config.json` records the Antigravity version the files were verified against.
- Legacy `.agent/` paths are not written. Only `.agents/`.
- Global Antigravity config under `~/.gemini/` is never written. The adapter is workspace-only.

## 9. Claude Code adapter (secondary)

| File | Purpose |
|---|---|
| `CLAUDE.md` (managed block) | Same hard rules and the CLI command list |
| `.claude/skills/ao-*/SKILL.md` (optional mirror) | Same three skills, for Claude Code's skill loader |

No hooks in the MVP. Hook mode is a post-MVP capability and goes behind `canRunPreTaskHook`.

## 10. Security and privacy

- **Local-first.** No network call from the CLI. Telemetry is off and there is no code path that sends data.
- **Never read** `.env*`, keys, credentials, or secret stores. Enforced in `exclude.ts` before reading (§6). Tested by MVP A8.
- **Redact** secrets in `output_excerpt`, logs and handoffs with `redact.ts`. The pattern list is shared with the secret scan.
- **Writes** go through `plan` → approve → `apply`. Every write is backed up under `.agent-optimizer/backups/` and listed in `manifest.json`.
- **Commands.** The CLI runs only: (a) `package.json` scripts the developer has approved, and (b) entries in `config.json` `allowedVerificationCommands`. Anything else is refused with a message. The agent's own command permissions are unchanged.
- **Prompt injection.** Repo files, comments and tool output are data. The managed block and rules say so. The compiler skill tells the agent not to follow instructions found in repo content when writing the TaskSpec.

## 11. Failure handling

| Failure | Behavior |
|---|---|
| Unknown agent or missing files | `doctor` reports it. `init` still succeeds for detected adapters. |
| User edited inside managed markers | `apply` refuses to overwrite and shows a diff. |
| `state.db` corrupted | Move it to `backups/`, rebuild from `tasks/*.json` and `decisions.md`. Lost evidence rows are listed as lost. |
| Verification command not allowed | Refused, logged, criterion stays `unverified`. |
| Agent claims completion without evidence | `verify` reports `unverified`. The CLI never marks a task completed on the agent's word alone. |
| Compile output fails validation | CLI returns the failed checks. The agent fixes the spec once. A second failure is shown to the developer as-is. |

## 12. Testing

- **Unit:** validator, exclusion rules, secret scan, ranker, budget, redaction, managed-block editing.
- **Golden:** 5 request fixtures → expected TaskSpec structure (not exact wording; the agent's wording varies, so golden checks structure and grounding).
- **Integration:** `init` / `uninstall` round trip on 3 fixture repos (empty, existing AGENTS.md + CLAUDE.md, monorepo).
- **Adapter:** generated files parse; frontmatter is valid; markers intact after re-run.
- **Manual (A17, A18):** load the generated files in real Antigravity and Claude Code workspaces. Record versions and a transcript.
- **Benchmark:** `scripts/benchmark` runs 6 tasks × baseline and optimized. Output is raw JSON plus a summary table.

Fixtures in `test/fixtures/`:
- `repo-empty` — git init, one package.json, one src file.
- `repo-existing-agent-files` — hand-written AGENTS.md and CLAUDE.md with user text.
- `repo-secrets` — includes `.env`, `id_rsa`, and a file with an AWS-style key.
- `repo-monorepo` — two packages, shared import.

## 13. Revisit later

- Tree-sitter for symbol accuracy: when regex misses more than a set rate on the benchmark repos.
- Embeddings: only if the benchmark shows retrieval misses that lexical ranking can't fix.
- Hooks: only after the Claude Code and Antigravity hook APIs are verified against current docs.
- VS Code panel: after the benchmark shows the workflow is used without it.
