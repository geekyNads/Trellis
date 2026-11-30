// doctor: read-only health report. Never fails setup; unknown agents are reported only.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STATE_DIR, readConfig } from './config.js';
import { Detection } from './detect.js';
import { openDb, schemaVersion, SCHEMA_VERSION } from './db.js';
import { hasBlock } from './managed-block.js';
import { manifestPath } from './manifest.js';
import { GI_START, GI_END } from './init.js';

export interface Check {
  name: string;
  status: 'ok' | 'info' | 'warn';
  detail: string;
}

export function runDoctor(d: Detection): Check[] {
  const checks: Check[] = [];
  const root = d.root;

  checks.push({ name: 'git repository', status: 'ok', detail: root });
  checks.push({
    name: 'languages',
    status: 'info',
    detail: d.languages.length ? d.languages.join(', ') : 'none detected',
  });
  const scriptNames = Object.keys(d.scripts);
  checks.push({
    name: 'package.json scripts',
    status: 'info',
    detail: scriptNames.length ? scriptNames.join(', ') : 'none found',
  });

  const config = readConfig(root);
  checks.push(
    config
      ? { name: 'config', status: 'ok', detail: `${STATE_DIR}/config.json (version ${config.version})` }
      : { name: 'config', status: 'warn', detail: 'not initialized; run `agent-optimizer init`' },
  );

  const dbPath = join(root, STATE_DIR, 'state.db');
  if (existsSync(dbPath)) {
    const db = openDb(dbPath);
    const v = schemaVersion(db);
    db.close();
    checks.push(
      v === SCHEMA_VERSION
        ? { name: 'state database', status: 'ok', detail: `schema v${v}` }
        : { name: 'state database', status: 'warn', detail: `schema v${v}, expected v${SCHEMA_VERSION}` },
    );
  } else {
    checks.push({ name: 'state database', status: 'warn', detail: 'missing; run `agent-optimizer init`' });
  }

  checks.push(
    existsSync(manifestPath(root))
      ? { name: 'manifest', status: 'ok', detail: 'present' }
      : { name: 'manifest', status: 'warn', detail: 'missing; uninstall cannot list files' },
  );

  const giPath = join(root, '.gitignore');
  const giText = existsSync(giPath) ? readFileSync(giPath, 'utf8') : '';
  checks.push(
    hasBlock(giText, GI_START, GI_END)
      ? { name: '.gitignore block', status: 'ok', detail: 'private state ignored' }
      : { name: '.gitignore block', status: 'warn', detail: 'missing; private state may be committed' },
  );

  for (const a of d.agents) {
    checks.push({
      name: `agent: ${a.id}`,
      status: 'info',
      detail: a.detected ? `detected (${a.reason}); install with \`agent-optimizer adapter ${a.id}\`` : 'not detected',
    });
  }

  for (const f of d.unsupportedAgentFiles) {
    checks.push({ name: `unsupported agent file: ${f}`, status: 'info', detail: 'reported only; left untouched' });
  }

  return checks;
}
