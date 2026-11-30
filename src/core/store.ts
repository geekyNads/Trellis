// Typed access to .agent-optimizer/state.db (schema v1). All writes are parameterised.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { STATE_DIR } from './config.js';
import { openDb } from './db.js';
import type { TaskSpec, TaskState } from './task-spec.js';
import type { BundleItem } from './context/bundle.js';

export function openStore(root: string): DatabaseSync {
  const path = join(root, STATE_DIR, 'state.db');
  if (!existsSync(path)) throw new Error('not initialized: run `agent-optimizer init` first');
  return openDb(path);
}

const now = () => new Date().toISOString();

export interface TaskRow {
  id: string;
  request: string;
  spec: TaskSpec | null;
  state: TaskState;
}

export function createDraft(db: DatabaseSync, id: string, request: string): void {
  db.prepare('INSERT INTO tasks (id, request, spec_json, state, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, ?)').run(
    id,
    request,
    'draft',
    now(),
    now(),
  );
}

export function getTask(db: DatabaseSync, id: string): TaskRow | null {
  const row = db.prepare('SELECT id, request, spec_json, state FROM tasks WHERE id = ?').get(id) as
    | { id: string; request: string; spec_json: string | null; state: TaskState }
    | undefined;
  if (!row) return null;
  return { id: row.id, request: row.request, spec: row.spec_json ? (JSON.parse(row.spec_json) as TaskSpec) : null, state: row.state };
}

export function saveSpec(db: DatabaseSync, spec: TaskSpec): void {
  db.prepare('UPDATE tasks SET spec_json = ?, state = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(spec), spec.state, now(), spec.id);
}

export function setState(db: DatabaseSync, id: string, state: TaskState): void {
  db.prepare('UPDATE tasks SET state = ?, updated_at = ? WHERE id = ?').run(state, now(), id);
}

// Most recently updated task that is not finished. Used when --task is omitted.
export function activeTask(db: DatabaseSync): TaskRow | null {
  const row = db
    .prepare("SELECT id FROM tasks WHERE state NOT IN ('completed','cancelled') ORDER BY updated_at DESC LIMIT 1")
    .get() as { id: string } | undefined;
  return row ? getTask(db, row.id) : null;
}

// Most recently updated task of any state. Used when no task is active (e.g. handoff after completion).
export function latestTask(db: DatabaseSync): TaskRow | null {
  const row = db.prepare('SELECT id FROM tasks ORDER BY updated_at DESC LIMIT 1').get() as { id: string } | undefined;
  return row ? getTask(db, row.id) : null;
}

export function listTasks(db: DatabaseSync): TaskRow[] {
  const rows = db.prepare('SELECT id FROM tasks ORDER BY updated_at DESC').all() as { id: string }[];
  return rows.map((r) => getTask(db, r.id)!);
}

export function saveContext(db: DatabaseSync, taskId: string, items: BundleItem[]): void {
  db.prepare('DELETE FROM context_items WHERE task_id = ?').run(taskId);
  const ins = db.prepare('INSERT INTO context_items (task_id, path, score, reason, tokens) VALUES (?, ?, ?, ?, ?)');
  for (const i of items) ins.run(taskId, i.path, i.score, i.included ? i.reason : `${i.reason} [not included]`, i.tokens);
}

export function addContextRequest(db: DatabaseSync, taskId: string, path: string, why: string): void {
  db.prepare(
    `INSERT INTO context_items (task_id, path, score, reason, tokens) VALUES (?, ?, 0, ?, 0)
     ON CONFLICT(task_id, path) DO UPDATE SET reason = excluded.reason`,
  ).run(taskId, path, `requested: ${why}`);
}

export interface EvidenceRow {
  id: number;
  kind: string;
  command: string;
  exit_code: number;
  output_excerpt: string;
  created_at: string;
}

export function addEvidence(db: DatabaseSync, taskId: string, kind: string, command: string, exitCode: number, excerpt: string): void {
  db.prepare('INSERT INTO evidence (task_id, kind, command, exit_code, output_excerpt, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    taskId,
    kind,
    command,
    exitCode,
    excerpt,
    now(),
  );
}

export function listEvidence(db: DatabaseSync, taskId: string): EvidenceRow[] {
  return db.prepare('SELECT id, kind, command, exit_code, output_excerpt, created_at FROM evidence WHERE task_id = ? ORDER BY id').all(taskId) as unknown as EvidenceRow[];
}

export function listContext(db: DatabaseSync, taskId: string): { path: string; score: number; reason: string; tokens: number }[] {
  return db.prepare('SELECT path, score, reason, tokens FROM context_items WHERE task_id = ? ORDER BY score DESC, path').all(taskId) as unknown as {
    path: string;
    score: number;
    reason: string;
    tokens: number;
  }[];
}
