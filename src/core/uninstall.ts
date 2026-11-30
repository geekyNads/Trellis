// uninstall: remove the files and blocks we created or changed, restore backups, and remove our state folder.
// Everything under .agent-optimizer/ is ours (tasks, sessions, state, backups), so it is removed as one listed item.
import { existsSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { STATE_DIR } from './config.js';
import { readManifest } from './manifest.js';
import { removeBlock } from './managed-block.js';
import { rmdirSync, readdirSync } from 'node:fs';

export type UninstallChange =
  | { path: string; action: 'delete'; summary: string }
  | { path: string; action: 'delete-dir'; summary: string }
  | { path: string; action: 'strip-block'; after: string; deleteFileIfEmpty: boolean; summary: string }
  | { path: string; action: 'restore'; after: string; summary: string };

export interface UninstallPlan {
  changes: UninstallChange[];
  hasManifest: boolean;
}

export function planUninstall(root: string): UninstallPlan {
  const manifest = readManifest(root);
  if (!manifest) return { changes: [], hasManifest: false };

  const changes: UninstallChange[] = [];
  for (const e of manifest.entries) {
    const abs = join(root, e.path);
    if (e.kind === 'created') {
      if (existsSync(abs)) changes.push({ path: e.path, action: 'delete', summary: 'created by init' });
      continue;
    }
    if (e.kind === 'managed-file') {
      if (e.createdFile) {
        if (existsSync(abs)) changes.push({ path: e.path, action: 'delete', summary: 'created by install' });
      } else if (e.backup && existsSync(join(root, e.backup))) {
        changes.push({ path: e.path, action: 'restore', after: readFileSync(join(root, e.backup), 'utf8'), summary: 'restore the file as it was before install' });
      }
      continue;
    }
    if (existsSync(abs)) {
      const { text, found } = removeBlock(readFileSync(abs, 'utf8'), e.start, e.end);
      if (found) {
        changes.push({
          path: e.path,
          action: 'strip-block',
          after: text,
          deleteFileIfEmpty: e.createdFile,
          summary: e.createdFile ? 'created by init; removed' : 'remove agent-optimizer block, keep your text',
        });
      }
    }
  }

  const stateDir = join(root, STATE_DIR);
  if (existsSync(stateDir)) {
    // Drop per-file entries inside the state folder; the folder itself is removed as one item.
    const outside = changes.filter((c) => !c.path.startsWith(`${STATE_DIR}/`));
    outside.push({ path: STATE_DIR, action: 'delete-dir', summary: 'tasks, handoffs, database, backups and manifest created by agent-optimizer' });
    return { changes: outside, hasManifest: true };
  }
  return { changes, hasManifest: true };
}

export function applyUninstall(root: string, plan: UninstallPlan): void {
  // Remove the state folder last, after the files outside it are fixed.
  const ordered = [...plan.changes].sort((a, b) => Number(a.action === 'delete-dir') - Number(b.action === 'delete-dir'));
  for (const c of ordered) {
    const abs = join(root, c.path);
    switch (c.action) {
      case 'delete':
        if (existsSync(abs)) unlinkSync(abs);
        pruneEmptyParents(root, dirname(abs));
        break;
      case 'delete-dir':
        rmSync(abs, { recursive: true, force: true });
        break;
      case 'restore':
        writeFileSync(abs, c.after, 'utf8');
        break;
      case 'strip-block':
        if (c.deleteFileIfEmpty && c.after.trim() === '') {
          unlinkSync(abs);
          pruneEmptyParents(root, dirname(abs));
        } else {
          writeFileSync(abs, c.after, 'utf8');
        }
        break;
    }
  }
}

// Removes folders left empty by a deleted file, walking up to (not including) the repo root.
function pruneEmptyParents(root: string, dir: string): void {
  let d = dir;
  while (d.startsWith(root) && d !== root && existsSync(d) && readdirSync(d).length === 0) {
    rmdirSync(d);
    d = dirname(d);
  }
}
