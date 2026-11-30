// Shows planned file changes and asks for approval. Nothing is written here.
import { createInterface } from 'node:readline/promises';
import type { PlannedChange } from '../core/init.js';
import type { UninstallChange } from '../core/uninstall.js';

export function renderInitPlan(changes: PlannedChange[], manifestNote: boolean): string {
  const lines = ['Planned changes:'];
  for (const c of changes) {
    lines.push(`  ${c.action === 'create' ? '+' : '~'} ${c.path}  — ${c.summary}`);
  }
  if (manifestNote) lines.push('  + .agent-optimizer/manifest.json  — list of files to remove on uninstall');
  return lines.join('\n');
}

export function renderUninstallPlan(changes: UninstallChange[]): string {
  const lines = ['Planned removals:'];
  for (const c of changes) {
    const mark = c.action === 'restore' || c.action === 'strip-block' ? '~' : '-';
    lines.push(`  ${mark} ${c.path}  — ${c.summary}`);
  }
  return lines.join('\n');
}

export async function confirm(question: string, assumeYes: boolean): Promise<boolean> {
  if (assumeYes) return true;
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`${question} [y/N] `);
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}
