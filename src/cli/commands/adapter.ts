import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { applyFileWrites, type FileWrite } from '../../core/apply.js';
import { readConfig, serializeConfig, STATE_DIR, CONFIG_FILE } from '../../core/config.js';
import { findGitRoot } from '../../core/detect.js';
import { confirm } from '../approve.js';
import { adapters, getAdapter } from '../../adapters/index.js';

export async function runAdapter(cwd: string, argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args: argv, options: { yes: { type: 'boolean' } }, allowPositionals: true, strict: true });
  const id = positionals[0];
  const adapter = id ? getAdapter(id) : undefined;
  if (!adapter) {
    console.error(`usage: adapter <${adapters.map((a) => a.id).join('|')}> [--yes]`);
    return 2;
  }
  const root = findGitRoot(cwd);
  if (!root) {
    console.error('agent-optimizer: not inside a git repository.');
    return 1;
  }
  const config = readConfig(root);
  if (!config) {
    console.error('agent-optimizer: run `agent-optimizer init` before installing an adapter.');
    return 1;
  }

  const writes: FileWrite[] = adapter.plan(root);
  if (writes.length === 0) {
    console.log(`${adapter.label}: already installed. Nothing to change.`);
    return 0;
  }
  console.log(`${adapter.label} — planned changes:`);
  for (const w of writes) console.log(`  ${w.action === 'create' ? '+' : '~'} ${w.path}  — ${w.summary}`);
  if (!values.yes && !process.stdin.isTTY) {
    console.error('Not approved: run interactively or pass --yes.');
    return 2;
  }
  if (!(await confirm(`Install ${adapter.label} files?`, values.yes ?? false))) {
    console.log('Cancelled. No files were changed.');
    return 0;
  }

  applyFileWrites(root, writes);
  // config.json is ours (created by init, tracked there), so updating it here does not need its own backup entry.
  writeFileSync(join(root, STATE_DIR, CONFIG_FILE), serializeConfig({ ...config, adapters: { ...config.adapters, [adapter.id]: true } }), 'utf8');
  console.log(`Installed ${adapter.label}. Run \`agent-optimizer doctor\` to check.`);
  return 0;
}
