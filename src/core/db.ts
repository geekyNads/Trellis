// SQLite state via node:sqlite (stdlib, no native build). Schema v1 from docs/architecture.md §7.
import { DatabaseSync } from 'node:sqlite';

export const SCHEMA_VERSION = 1;

const SCHEMA_V1 = `
CREATE TABLE tasks (id TEXT PRIMARY KEY, request TEXT, spec_json TEXT, state TEXT, created_at TEXT, updated_at TEXT);
CREATE TABLE context_items (task_id TEXT, path TEXT, score REAL, reason TEXT, tokens INTEGER, PRIMARY KEY (task_id, path));
CREATE TABLE evidence (id INTEGER PRIMARY KEY, task_id TEXT, kind TEXT, command TEXT, exit_code INTEGER, output_excerpt TEXT, created_at TEXT);
CREATE TABLE decisions (id INTEGER PRIMARY KEY, statement TEXT, rationale TEXT, source TEXT, created_at TEXT);
CREATE TABLE metrics (id INTEGER PRIMARY KEY, task_id TEXT, name TEXT, value REAL, source TEXT CHECK (source IN ('measured','estimated')), created_at TEXT);
`;

export function openDb(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  migrate(db);
  return db;
}

export function migrate(db: DatabaseSync): void {
  const current = schemaVersion(db);
  if (current < 1) {
    db.exec('BEGIN');
    try {
      db.exec(SCHEMA_V1);
      db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

export function schemaVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
  return row.user_version;
}
