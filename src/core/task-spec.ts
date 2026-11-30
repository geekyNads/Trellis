// TaskSpec type and validator (docs/architecture.md §5). Validation is code, not prompt.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readConfig } from './config.js';

export type Evidence = 'test' | 'build' | 'lint' | 'diff' | 'manual';
export type TaskState = 'draft' | 'clarifying' | 'ready' | 'running' | 'verifying' | 'blocked' | 'completed' | 'cancelled';

export interface Criterion {
  id: string;
  text: string;
  evidence: Evidence;
}

export interface TaskSpec {
  id: string;
  request: string;
  goal: string;
  scope: string[];
  nonGoals: string[];
  constraints: string[];
  assumptions: string[];
  clarifyingQuestion?: string;
  requirements: string[];
  acceptanceCriteria: Criterion[];
  verificationCommands: string[];
  risk: 'low' | 'medium' | 'high';
  state: TaskState;
}

const EVIDENCE: Evidence[] = ['test', 'build', 'lint', 'diff', 'manual'];
const STATES: TaskState[] = ['draft', 'clarifying', 'ready', 'running', 'verifying', 'blocked', 'completed', 'cancelled'];

export function newTaskId(now = new Date(), rand = Math.floor(Math.random() * 0xffff)): string {
  const d = now.toISOString().slice(0, 10).replace(/-/g, '');
  return `task-${d}-${rand.toString(16).padStart(4, '0')}`;
}

// Commands the CLI may run as verification: package.json scripts as "npm run <name>", plus config allow-list.
export function allowedCommands(root: string): string[] {
  const out: string[] = [];
  const pkgPath = join(root, 'package.json');
  if (existsSync(pkgPath)) {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { scripts?: Record<string, string> };
    for (const name of Object.keys(pkg.scripts ?? {})) {
      out.push(`npm run ${name}`);
      if (name === 'test') out.push('npm test');
    }
  }
  out.push(...(readConfig(root)?.allowedVerificationCommands ?? []));
  return out;
}

// Returns human-readable errors. An empty list means valid.
export function validateSpec(raw: unknown, root: string): string[] {
  const errors: string[] = [];
  if (typeof raw !== 'object' || raw === null) return ['spec must be a JSON object'];
  const s = raw as Partial<TaskSpec>;

  if (typeof s.id !== 'string' || !/^task-\d{8}-[0-9a-f]{4}$/.test(s.id)) errors.push('id must look like task-YYYYMMDD-xxxx');
  if (typeof s.request !== 'string' || s.request.trim() === '') errors.push('request must be non-empty text');
  if (typeof s.goal !== 'string' || s.goal.trim() === '') errors.push('goal must be non-empty');
  else if (s.goal.length > 200) errors.push('goal must be at most 200 characters');

  if (!Array.isArray(s.scope)) errors.push('scope must be an array');
  else {
    for (const p of s.scope) {
      if (typeof p !== 'string' || p.trim() === '') errors.push('scope entries must be non-empty strings');
      else if (!p.startsWith('new:') && !/[*?[]/.test(p) && !existsSync(join(root, p))) {
        errors.push(`scope path does not exist: ${p} (mark new files with "new:")`);
      }
    }
  }

  for (const key of ['nonGoals', 'constraints', 'assumptions', 'requirements'] as const) {
    if (s[key] !== undefined && !Array.isArray(s[key])) errors.push(`${key} must be an array`);
  }

  if (!Array.isArray(s.acceptanceCriteria) || s.acceptanceCriteria.length === 0) {
    errors.push('acceptanceCriteria must have at least one entry');
  } else {
    for (const c of s.acceptanceCriteria) {
      if (!c || typeof c.text !== 'string' || c.text.trim() === '') errors.push('each criterion needs text');
      if (!c || !EVIDENCE.includes(c.evidence)) errors.push(`criterion evidence must be one of ${EVIDENCE.join(', ')}`);
    }
  }

  if (!Array.isArray(s.verificationCommands)) errors.push('verificationCommands must be an array');
  else {
    const allowed = new Set(allowedCommands(root));
    for (const cmd of s.verificationCommands) {
      if (!allowed.has(cmd)) errors.push(`verification command not allowed (not in package.json scripts or config): ${cmd}`);
    }
  }

  if (!['low', 'medium', 'high'].includes(s.risk as string)) errors.push('risk must be low, medium or high');
  if (s.clarifyingQuestion !== undefined && s.state !== 'clarifying') {
    errors.push('clarifyingQuestion is only allowed when state is "clarifying"');
  }
  if (s.state !== undefined && !STATES.includes(s.state)) errors.push('state is not a valid task state');
  return errors;
}
