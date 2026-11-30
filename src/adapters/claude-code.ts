// Claude Code: skills mirrored under .claude/skills/, plus a managed section in CLAUDE.md. No hooks in the MVP.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { planBlock, planFile, type FileWrite } from '../core/apply.js';
import type { Check } from '../core/doctor.js';
import { hasBlock } from '../core/managed-block.js';
import { BLOCK_END, BLOCK_START, templateFiles, templateText, type Adapter } from './adapter.js';

export const claudeCode: Adapter = {
  id: 'claude-code',
  label: 'Claude Code',

  plan(root: string): FileWrite[] {
    const writes: FileWrite[] = [];
    for (const f of templateFiles('claude-code')) {
      if (!f.rel.startsWith('skills/')) continue;
      const w = planFile(root, `.claude/${f.rel}`, f.text, 'Claude Code skill');
      if (w) writes.push(w);
    }
    const block = planBlock(root, 'CLAUDE.md', templateText('claude-code', 'CLAUDE.block.md'), BLOCK_START, BLOCK_END, 'agent-optimizer section in CLAUDE.md');
    if (block) writes.push(block);
    return writes;
  },

  check(root: string): Check[] {
    const checks: Check[] = [];
    const skill = join(root, '.claude/skills/ao-task-compiler/SKILL.md');
    checks.push(
      existsSync(skill)
        ? { name: 'claude-code skills', status: 'ok', detail: '.claude/skills/ao-* present' }
        : { name: 'claude-code skills', status: 'warn', detail: 'not installed; run `agent-optimizer adapter claude-code`' },
    );
    const md = join(root, 'CLAUDE.md');
    const has = existsSync(md) && hasBlock(readFileSync(md, 'utf8'), BLOCK_START, BLOCK_END);
    checks.push(
      has
        ? { name: 'CLAUDE.md block', status: 'ok', detail: 'managed section present' }
        : { name: 'CLAUDE.md block', status: 'warn', detail: 'managed section missing; Claude Code may not read the rules' },
    );
    return checks;
  },
};
