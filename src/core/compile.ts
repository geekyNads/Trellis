// compile: brief (deterministic facts for the agent's one semantic pass) and spec (validate, then save).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readConfig, STATE_DIR } from './config.js';
import { detectRepo } from './detect.js';
import { gatherCandidates } from './context/candidates.js';
import { allowedCommands, newTaskId, validateSpec, TaskSpec } from './task-spec.js';
import { createDraft, getTask, saveSpec, type TaskRow } from './store.js';
import type { DatabaseSync } from 'node:sqlite';

export interface Brief {
  taskId: string;
  request: string;
  repo: { languages: string[]; scripts: string[]; allowedVerificationCommands: string[] };
  candidates: { path: string; score: number; reasons: string[] }[];
  specPath: string; // where the agent should save the TaskSpec before `compile --spec`
}

export function buildBrief(root: string, db: DatabaseSync, request: string): Brief {
  if (!request.trim()) throw new Error('request must be non-empty');
  const d = detectRepo(root);
  const taskId = newTaskId();
  createDraft(db, taskId, request);
  mkdirSync(join(root, STATE_DIR, 'tmp'), { recursive: true }); // the agent saves its spec here
  const candidates = gatherCandidates(root, request, [])
    .filter((c) => c.score > 0 && !c.exclusion)
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path))
    .slice(0, 20)
    .map((c) => ({ path: c.path, score: c.score, reasons: c.reasons }));
  return {
    taskId,
    request,
    repo: {
      languages: d.languages,
      scripts: Object.keys(d.scripts),
      allowedVerificationCommands: allowedCommands(root),
    },
    candidates,
    specPath: `${STATE_DIR}/tmp/spec-${taskId}.json`,
  };
}

export type CompileResult = { ok: true; task: TaskRow; state: TaskSpec['state'] } | { ok: false; errors: string[] };

export function compileSpec(root: string, db: DatabaseSync, specFile: string): CompileResult {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(join(root, specFile), 'utf8'));
  } catch (err) {
    return { ok: false, errors: [`cannot read spec JSON: ${(err as Error).message}`] };
  }
  const id = (raw as { id?: string })?.id;
  const existing = id ? getTask(db, id) : null;
  if (!existing) return { ok: false, errors: [`unknown task id: ${id ?? '(missing)'}; run compile --request first`] };

  const errors = validateSpec(raw, root);
  if (existing.request !== (raw as TaskSpec).request) errors.push('request must match the original request text exactly');
  if (errors.length) return { ok: false, errors };

  const spec = raw as TaskSpec;
  // The agent proposes; the CLI decides the lifecycle state. Completion is never set here.
  spec.state = spec.clarifyingQuestion ? 'clarifying' : 'ready';
  saveSpec(db, spec);
  const dir = join(root, STATE_DIR, 'tasks');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${spec.id}.json`), JSON.stringify(spec, null, 2) + '\n', 'utf8');
  return { ok: true, task: getTask(db, spec.id)!, state: spec.state };
}

export function configuredBudget(root: string): { maxItems: number; maxTokens: number } {
  const cfg = readConfig(root);
  return { maxItems: cfg?.optimization.maxContextItems ?? 24, maxTokens: cfg?.optimization.maxTokens ?? 12000 };
}
