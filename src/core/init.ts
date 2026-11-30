// init: plan (read-only) then apply (after approval). Writes only .agent-optimizer/ and a .gitignore block; adapters are installed separately.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { STATE_DIR, CONFIG_FILE, defaultConfig, serializeConfig } from './config.js';
import { Detection } from './detect.js';
import { openDb } from './db.js';
import { upsertBlock } from './managed-block.js';
import { MANIFEST_FILE, Manifest, ManifestEntry, manifestPath, readManifest } from './manifest.js';

export const GI_START = '# agent-optimizer:start';
export const GI_END = '# agent-optimizer:end';
export const GITIGNORE_BODY = [
  `${STATE_DIR}/state.db`,
  `${STATE_DIR}/state.db-*`,
  `${STATE_DIR}/sessions/`,
  `${STATE_DIR}/logs/`,
  `${STATE_DIR}/backups/`,
  `${STATE_DIR}/tmp/`,
  `${STATE_DIR}/${MANIFEST_FILE}`,
].join('\n');

export interface PlannedChange {
  path: string; // repo-relative
  action: 'create' | 'update';
  kind: 'text' | 'sqlite';
  before: string | null; // null when the file does not exist yet
  after: string; // new text, or a description for sqlite
  managed?: { start: string; end: string }; // set when we only own a block inside the file
  summary: string;
}

export interface InitPlan {
  changes: PlannedChange[];
  alreadyInitialized: boolean;
}

export function planInit(d: Detection): InitPlan {
  const changes: PlannedChange[] = [];
  const abs = (p: string) => join(d.root, p);

  const configRel = `${STATE_DIR}/${CONFIG_FILE}`;
  if (!existsSync(abs(configRel))) {
    const adapters = {
      antigravity: d.agents.find((a) => a.id === 'antigravity')?.detected ?? false,
      'claude-code': d.agents.find((a) => a.id === 'claude-code')?.detected ?? false,
    };
    changes.push({
      path: configRel,
      action: 'create',
      kind: 'text',
      before: null,
      after: serializeConfig(defaultConfig(adapters)),
      summary: 'settings (budgets, detected adapters, privacy: telemetry off)',
    });
  }

  const dbRel = `${STATE_DIR}/state.db`;
  if (!existsSync(abs(dbRel))) {
    changes.push({ path: dbRel, action: 'create', kind: 'sqlite', before: null, after: 'empty SQLite database, schema v1', summary: 'local task and evidence store' });
  }

  const giRel = '.gitignore';
  const giBefore = existsSync(abs(giRel)) ? readFileSync(abs(giRel), 'utf8') : null;
  const giAfter = upsertBlock(giBefore ?? '', GITIGNORE_BODY, GI_START, GI_END);
  if (giAfter !== (giBefore ?? '')) {
    changes.push({
      path: giRel,
      action: giBefore === null ? 'create' : 'update',
      kind: 'text',
      before: giBefore,
      after: giAfter,
      managed: { start: GI_START, end: GI_END },
      summary: 'ignore private state (database, sessions, logs, backups)',
    });
  }

  return { changes, alreadyInitialized: changes.length === 0 && existsSync(abs(configRel)) };
}

export function applyInit(root: string, plan: InitPlan): void {
  const entries: ManifestEntry[] = readManifest(root)?.entries ?? [];
  const backupDir = join(root, STATE_DIR, 'backups');

  for (const c of plan.changes) {
    const abs = join(root, c.path);
    mkdirSync(dirname(abs), { recursive: true });

    if (c.kind === 'sqlite') {
      openDb(abs).close();
      entries.push({ path: c.path, kind: 'created' });
      continue;
    }

    if (c.managed) {
      let backup: string | undefined;
      if (c.before !== null) {
        mkdirSync(backupDir, { recursive: true });
        backup = join(STATE_DIR, 'backups', `${c.path.replace(/[^\w.-]/g, '_')}.${Date.now()}.bak`);
        copyFileSync(abs, join(root, backup));
      }
      writeFileSync(abs, c.after, 'utf8');
      entries.push({
        path: c.path,
        kind: 'managed-block',
        createdFile: c.before === null,
        start: c.managed.start,
        end: c.managed.end,
        ...(backup ? { backup } : {}),
      });
      continue;
    }

    if (c.before !== null) throw new Error(`refusing to overwrite existing ${c.path} without a managed block`);
    writeFileSync(abs, c.after, 'utf8');
    entries.push({ path: c.path, kind: 'created' });
  }

  const manifest: Manifest = { version: 1, entries };
  mkdirSync(join(root, STATE_DIR), { recursive: true });
  writeFileSync(manifestPath(root), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}
