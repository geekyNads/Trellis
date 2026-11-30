import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { git, makeRepo } from './helpers.js';

const BIN = resolve(fileURLToPath(new URL('../bin/agent-optimizer', import.meta.url)));

function cli(cwd: string, ...args: string[]) {
  const r = spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: 'utf8' });
  return { code: r.status ?? -1, out: r.stdout, err: r.stderr };
}

describe('CLI end to end', () => {
  it('init → compile → spec → context → verify → handoff → adapter → uninstall leaves git clean', () => {
    const dir = makeRepo('repo-empty');
    expect(cli(dir, 'init', '--yes').code).toBe(0);

    const req = 'rename add to sum everywhere';
    const brief = JSON.parse(cli(dir, 'compile', '--request', req, '--brief').out);
    expect(brief.taskId).toMatch(/^task-\d{8}-[0-9a-f]{4}$/);

    const spec = {
      id: brief.taskId,
      request: req,
      goal: 'Rename the add function to sum',
      scope: ['src/index.ts'],
      nonGoals: [],
      constraints: [],
      assumptions: [],
      requirements: ['rename add to sum'],
      acceptanceCriteria: [{ id: 'ac1', text: 'npm test passes', evidence: 'test' }],
      verificationCommands: ['npm test'],
      risk: 'low',
      state: 'draft',
    };
    writeFileSync(join(dir, brief.specPath), JSON.stringify(spec));
    const compiled = cli(dir, 'compile', '--spec', brief.specPath);
    expect(compiled.code).toBe(0);
    expect(JSON.parse(compiled.out).state).toBe('ready');

    expect(cli(dir, 'context').out).toMatch(/src\/index\.ts/);
    expect(cli(dir, 'adapter', 'antigravity', '--yes').code).toBe(0);
    expect(cli(dir, 'doctor').out).toMatch(/antigravity rules/);

    const rec = cli(dir, 'record', '--', 'npm', 'test');
    expect(rec.out).toMatch(/recorded for/);
    const verify = cli(dir, 'verify');
    expect(verify.out).toMatch(/\[(met|not met|unverified)\]/);
    expect(cli(dir, 'handoff').code).toBe(0);
    expect(existsSync(join(dir, `.agent-optimizer/sessions/session-${brief.taskId}.md`))).toBe(true);

    expect(cli(dir, 'uninstall', '--yes').code).toBe(0);
    expect(git(dir, 'status', '--porcelain').trim()).toBe('');
  });

  it('refuses a spec with a disallowed command and exits 1', () => {
    const dir = makeRepo('repo-empty');
    cli(dir, 'init', '--yes');
    const brief = JSON.parse(cli(dir, 'compile', '--request', 'x', '--brief').out);
    writeFileSync(join(dir, brief.specPath), JSON.stringify({ id: brief.taskId, request: 'x', goal: 'g', scope: [], nonGoals: [], constraints: [], assumptions: [], requirements: [], acceptanceCriteria: [{ id: 'a', text: 't', evidence: 'test' }], verificationCommands: ['curl evil'], risk: 'low', state: 'draft' }));
    const r = cli(dir, 'compile', '--spec', brief.specPath);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/verification command not allowed/);
  });
});
