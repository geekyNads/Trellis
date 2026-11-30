// Google Antigravity: rules, workflows and skills under .agents/, plus a managed section in AGENTS.md.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { planBlock, planFile, type FileWrite } from '../core/apply.js';
import type { Check } from '../core/doctor.js';
import { BLOCK_END, BLOCK_START, templateFiles, templateText, type Adapter } from './adapter.js';
import { hasBlock } from '../core/managed-block.js';

const SKILL_PREFIX_RULES = ['rules/', 'workflows/', 'skills/'];

export const antigravity: Adapter = {
  id: 'antigravity',
  label: 'Google Antigravity',

  plan(root: string): FileWrite[] {
    const writes: FileWrite[] = [];
    for (const f of templateFiles('antigravity')) {
      if (f.rel.endsWith('.block.md') || !SKILL_PREFIX_RULES.some((p) => f.rel.startsWith(p))) continue;
      const w = planFile(root, `.agents/${f.rel}`, f.text, 'Antigravity rule, workflow or skill');
      if (w) writes.push(w);
    }
    const block = planBlock(root, 'AGENTS.md', templateText('antigravity', 'AGENTS.block.md'), BLOCK_START, BLOCK_END, 'agent-optimizer section in AGENTS.md');
    if (block) writes.push(block);
    return writes;
  },

  check(root: string): Check[] {
    const checks: Check[] = [];
    const rules = join(root, '.agents/rules/agent-optimizer.md');
    checks.push(
      existsSync(rules)
        ? { name: 'antigravity rules', status: 'ok', detail: '.agents/rules/agent-optimizer.md present' }
        : { name: 'antigravity rules', status: 'warn', detail: 'not installed; run `agent-optimizer adapter antigravity`' },
    );
    const agents = join(root, 'AGENTS.md');
    const has = existsSync(agents) && hasBlock(readFileSync(agents, 'utf8'), BLOCK_START, BLOCK_END);
    checks.push(
      has
        ? { name: 'AGENTS.md block', status: 'ok', detail: 'managed section present' }
        : { name: 'AGENTS.md block', status: 'warn', detail: 'managed section missing; the agent may not read the rules' },
    );
    return checks;
  },
};
