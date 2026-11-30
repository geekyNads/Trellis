// Shared test helpers: copy a fixture into a temp git repo, and drive the real compile path.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { applyInit, planInit } from '../src/core/init.js';
import { detectRepo } from '../src/core/detect.js';
import { buildBrief, compileSpec } from '../src/core/compile.js';
import { openStore } from '../src/core/store.js';
import type { TaskSpec } from '../src/core/task-spec.js';

export const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
export const GOLDEN = fileURLToPath(new URL('./golden/', import.meta.url));

export function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=test', ...args], { cwd, encoding: 'utf8' });
}

export function makeRepo(name: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'ao-test-'));
  cpSync(join(FIXTURES, name), dir, { recursive: true });
  git(dir, 'init', '-q');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'fixture');
  return dir;
}

export function initRepo(dir: string): void {
  applyInit(dir, planInit(detectRepo(dir)));
}

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

// Creates a draft task through the real brief step.
export function startTask(root: string, request: string): { db: DatabaseSync; taskId: string; specPath: string } {
  const db = openStore(root);
  const brief = buildBrief(root, db, request);
  return { db, taskId: brief.taskId, specPath: brief.specPath };
}

// Writes the spec the agent would produce, then compiles it through the real compile step.
export function compileWith(root: string, db: DatabaseSync, specPath: string, spec: TaskSpec) {
  mkdirSync(dirname(join(root, specPath)), { recursive: true });
  writeFileSync(join(root, specPath), JSON.stringify(spec, null, 2), 'utf8');
  return compileSpec(root, db, specPath);
}

export function goldenSpec(file: string, taskId: string, request: string): TaskSpec {
  return { ...readJson<TaskSpec>(join(GOLDEN, file)), id: taskId, request };
}
