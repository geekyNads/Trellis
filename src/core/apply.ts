// Shared plan/apply for adapter installs. Every write is planned first, approved by the caller, then applied with backups and manifest entries.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { STATE_DIR } from './config.js';
import { upsertBlock } from './managed-block.js';
import { manifestPath, readManifest, type Manifest, type ManifestEntry } from './manifest.js';

export interface FileWrite {
  path: string;
  action: 'create' | 'update';
  mode: 'file' | 'block';
  before: string | null;
  after: string;
  start?: string;
  end?: string;
  summary: string;
}

// Whole-file write. Overwrites an existing file only after a backup; the backup is listed in the manifest.
export function planFile(root: string, path: string, desired: string, summary: string): FileWrite | null {
  const abs = join(root, path);
  const before = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
  if (before === desired) return null;
  return { path, action: before === null ? 'create' : 'update', mode: 'file', before, after: desired, summary };
}

// Writes only inside a marked block. Text outside the markers is never changed.
export function planBlock(root: string, path: string, body: string, start: string, end: string, summary: string): FileWrite | null {
  const abs = join(root, path);
  const before = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
  const after = upsertBlock(before ?? '', body, start, end);
  if (before !== null && after === before) return null;
  return { path, action: before === null ? 'create' : 'update', mode: 'block', before, after, start, end, summary };
}

export function applyFileWrites(root: string, writes: FileWrite[]): void {
  const existing: Manifest = readManifest(root) ?? { version: 1, entries: [] };
  const entries: ManifestEntry[] = [...existing.entries];
  const backupDir = join(root, STATE_DIR, 'backups');

  for (const w of writes) {
    const abs = join(root, w.path);
    mkdirSync(dirname(abs), { recursive: true });
    let backup: string | undefined;
    if (w.before !== null) {
      mkdirSync(backupDir, { recursive: true });
      backup = join(STATE_DIR, 'backups', `${w.path.replace(/[^\w.-]/g, '_')}.${Date.now()}.bak`);
      copyFileSync(abs, join(root, backup));
    }
    writeFileSync(abs, w.after, 'utf8');

    if (w.mode === 'block') {
      entries.push({ path: w.path, kind: 'managed-block', createdFile: w.before === null, start: w.start!, end: w.end!, ...(backup ? { backup } : {}) });
    } else {
      entries.push({ path: w.path, kind: 'managed-file', createdFile: w.before === null, ...(backup ? { backup } : {}) });
    }
  }
  mkdirSync(join(root, STATE_DIR), { recursive: true });
  writeFileSync(manifestPath(root), JSON.stringify({ version: 1, entries }, null, 2) + '\n', 'utf8');
}
