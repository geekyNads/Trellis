import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyFileWrites } from '../src/core/apply.js';
import { applyUninstall, planUninstall } from '../src/core/uninstall.js';
import { antigravity } from '../src/adapters/antigravity.js';
import { claudeCode } from '../src/adapters/claude-code.js';
import { initRepo, makeRepo } from './helpers.js';

describe('adapters (MVP A1, A2, A3, A4, A17/A18 files)', () => {
  it('antigravity installs files, keeps user text, and is idempotent', () => {
    const dir = makeRepo('repo-existing-agent-files');
    initRepo(dir);
    const agentsBefore = readFileSync(join(dir, 'AGENTS.md'), 'utf8');

    const writes = antigravity.plan(dir);
    expect(writes.map((w) => w.path)).toEqual(expect.arrayContaining(['.agents/rules/agent-optimizer.md', '.agents/workflows/ao-compile.md', '.agents/skills/ao-task-compiler/SKILL.md', 'AGENTS.md']));
    applyFileWrites(dir, writes);

    const agentsAfter = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
    expect(agentsAfter.startsWith(agentsBefore)).toBe(true);
    expect(agentsAfter).toContain('<!-- agent-optimizer:start -->');
    expect(antigravity.plan(dir)).toHaveLength(0);
    expect(antigravity.check(dir).every((c) => c.status === 'ok')).toBe(true);
  });

  it('claude-code installs its skills and a CLAUDE.md block', () => {
    const dir = makeRepo('repo-existing-agent-files');
    initRepo(dir);
    applyFileWrites(dir, claudeCode.plan(dir));
    expect(existsSync(join(dir, '.claude/skills/ao-handoff-verify/SKILL.md'))).toBe(true);
    expect(readFileSync(join(dir, 'CLAUDE.md'), 'utf8')).toContain('agent-optimizer:start');
  });

  it('uninstall after both adapters restores user files and leaves no folders behind', () => {
    const dir = makeRepo('repo-existing-agent-files');
    const agentsBefore = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
    const claudeBefore = readFileSync(join(dir, 'CLAUDE.md'), 'utf8');
    initRepo(dir);
    applyFileWrites(dir, [...antigravity.plan(dir), ...claudeCode.plan(dir)]);

    applyUninstall(dir, planUninstall(dir));
    expect(readFileSync(join(dir, 'AGENTS.md'), 'utf8')).toBe(agentsBefore);
    expect(readFileSync(join(dir, 'CLAUDE.md'), 'utf8')).toBe(claudeBefore);
    expect(existsSync(join(dir, '.agents'))).toBe(false);
    expect(existsSync(join(dir, '.claude'))).toBe(false);
    expect(existsSync(join(dir, '.agent-optimizer'))).toBe(false);
  });
});
