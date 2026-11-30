// uninstall: remove only what the manifest says we created; strip our managed blocks from files we only edited.
import { existsSync, readFileSync, readdirSync, rmdirSync, statSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { STATE_DIR } from './config.js';
import { manifestPath, readManifest } from './manifest.js';
import { removeBlock } from './managed-block.js';

export type UninstallChange =
  | { path: string; action: 'delete'; summary: string }
  | { path: string; action: 'strip-block'; after: string; deleteFileIfEmpty: boolean; summary: string };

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
  for (const e of manifest.entries) {
    if (e.kind === 'managed-block' && e.backup && existsSync(join(root, e.backup))) {
      changes.push({ path: e.backup, action: 'delete', summary: 'backup of your file from init' });
    }
  }
  return { changes, hasManifest: true };
}

export interface UninstallResult {
  leftover: string[]; // files inside .agent-optimizer/ we did not create, kept on purpose
}

export function applyUninstall(root: string, plan: UninstallPlan): UninstallResult {
  for (const c of plan.changes) {
    const abs = join(root, c.path);
    if (c.action === 'delete') {
      if (existsSync(abs)) unlinkSync(abs);
    } else if (c.deleteFileIfEmpty && c.after.trim() === '') {
      unlinkSync(abs);
    } else {
      writeFileSync(abs, c.after, 'utf8');
    }
  }
  if (plan.hasManifest) unlinkSync(manifestPath(root));
  const leftover = pruneEmptyDirs(join(root, STATE_DIR));
  return { leftover };
}

// Removes empty directories under dir (and dir itself if empty). Returns files that remain.
function pruneEmptyDirs(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const leftover: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else leftover.push(p);
    }
    if (readdirSync(d).length === 0) rmdirSync(d);
  };
  walk(dir);
  return leftover;
}
