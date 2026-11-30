// record: run an allowed verification command and store its exit code. verify: check criteria against stored evidence.
import { spawnSync } from 'node:child_process';
import type { DatabaseSync } from 'node:sqlite';
import { changedFiles } from './context/candidates.js';
import { redact } from './secrets.js';
import { addEvidence, getTask, listEvidence, setState, type EvidenceRow } from './store.js';
import { allowedCommands, type Criterion, type TaskSpec } from './task-spec.js';

const MAX_EXCERPT = 4000;
// Test runners print a zero count when no test ran (node --test, vitest, jest, pytest).
const ZERO_TESTS = /\btests\s+0\b|No test files found|\b0 tests? (ran|passed|collected)|\bcollected 0 items\b|\bNo tests found\b/i;

export function kindOf(command: string): string {
  if (/\btest\b|\bvitest\b|\bjest\b/.test(command)) return 'test';
  if (/\blint\b/.test(command)) return 'lint';
  if (/\bbuild\b|\btypecheck\b|\btsc\b/.test(command)) return 'build';
  return 'other';
}

export interface RecordResult {
  command: string;
  kind: string;
  exitCode: number;
  excerpt: string;
}

export function recordCommand(root: string, db: DatabaseSync, taskId: string, command: string): RecordResult {
  const task = getTask(db, taskId);
  if (!task) throw new Error(`unknown task: ${taskId}`);
  const cmd = command.trim();
  if (!allowedCommands(root).includes(cmd)) {
    throw new Error(`command not allowed: "${cmd}". Add it to allowedVerificationCommands in .agent-optimizer/config.json or use a package.json script.`);
  }
  const [bin, ...args] = cmd.split(/\s+/);
  const run = spawnSync(bin, args, { cwd: root, encoding: 'utf8', timeout: 10 * 60 * 1000, shell: false });
  const exitCode = run.status ?? (run.signal ? 128 : 1);
  const combined = redact(`${run.stdout ?? ''}${run.stderr ?? ''}`);
  const excerpt = combined.length > MAX_EXCERPT ? combined.slice(-MAX_EXCERPT) : combined;
  const kind = kindOf(cmd);
  addEvidence(db, taskId, kind, cmd, exitCode, excerpt);
  if (task.state === 'ready') setState(db, taskId, 'running');
  return { command: cmd, kind, exitCode, excerpt };
}

export type CriterionStatus = 'met' | 'not met' | 'unverified';

export interface CriterionResult {
  id: string;
  text: string;
  status: CriterionStatus;
  evidence: string; // human-readable line that supports the status
}

function inScope(path: string, scope: string[]): boolean {
  return scope.some((s) => !s.startsWith('new:') && (path === s || path.startsWith(s.replace(/\/$/, '') + '/')));
}

export function evaluateCriteria(root: string, spec: TaskSpec, evidence: EvidenceRow[]): CriterionResult[] {
  const changed = changedFiles(root);
  return spec.acceptanceCriteria.map((c: Criterion): CriterionResult => {
    if (c.evidence === 'manual') {
      return { id: c.id, text: c.text, status: 'unverified', evidence: 'manual check; the CLI cannot verify it' };
    }
    if (c.evidence === 'diff') {
      const hits = changed.filter((p) => inScope(p, spec.scope));
      return hits.length
        ? { id: c.id, text: c.text, status: 'met', evidence: `git status shows ${hits.join(', ')}` }
        : { id: c.id, text: c.text, status: 'unverified', evidence: 'no changed files in scope yet' };
    }
    // test / build / lint: the latest recorded run of a spec-approved command of this kind decides.
    const runs = evidence.filter((e) => e.kind === c.evidence && spec.verificationCommands.includes(e.command));
    const latest = runs[runs.length - 1];
    if (!latest) return { id: c.id, text: c.text, status: 'unverified', evidence: `no recorded ${c.evidence} run` };
    // A run that exits 0 but executed no tests is not evidence that tests pass.
    if (latest.kind === 'test' && latest.exit_code === 0 && ZERO_TESTS.test(latest.output_excerpt)) {
      return { id: c.id, text: c.text, status: 'unverified', evidence: `${latest.command} exited 0 but ran no tests (evidence #${latest.id})` };
    }
    const line = `${latest.command} → exit ${latest.exit_code} (evidence #${latest.id})`;
    return latest.exit_code === 0
      ? { id: c.id, text: c.text, status: 'met', evidence: line }
      : { id: c.id, text: c.text, status: 'not met', evidence: line };
  });
}

export interface VerifyResult {
  taskId: string;
  criteria: CriterionResult[];
  complete: boolean;
}

export function verifyTask(root: string, db: DatabaseSync, taskId: string): VerifyResult {
  const task = getTask(db, taskId);
  if (!task?.spec) throw new Error(`task ${taskId} has no spec; run compile first`);
  const criteria = evaluateCriteria(root, task.spec, listEvidence(db, taskId));
  const complete = criteria.every((c) => c.status === 'met');
  setState(db, taskId, complete ? 'completed' : 'verifying');
  return { taskId, criteria, complete };
}
