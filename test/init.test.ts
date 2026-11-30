import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { detectRepo } from '../src/core/detect.js';
import { applyInit, planInit } from '../src/core/init.js';
import { openDb, schemaVersion } from '../src/core/db.js';
import { readConfig } from '../src/core/config.js';
import { removeBlock, upsertBlock } from '../src/core/managed-block.js';
import { applyUninstall, planUninstall } from '../src/core/uninstall.js';
import { runDoctor } from '../src/core/doctor.js';

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const CORE = fileURLToPath(new URL('../src/core/', import.meta.url));
const START = '# agent-optimizer:start';
const END = '# agent-optimizer:end';

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=test', ...args], {
    cwd,
    encoding: 'utf8',
  });
}

// Copies a fixture into a fresh temp dir, makes it a git repo with one commit.
function makeRepo(name: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'ao-test-'));
  cpSync(join(FIXTURES, name), dir, { recursive: true });
  git(dir, 'init', '-q');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'fixture');
  return dir;
}

function initRepo(dir: string): void {
  applyInit(dir, planInit(detectRepo(dir)));
}

describe('managed block', () => {
  it('round-trips a newline-terminated file byte-for-byte', () => {
    const original = 'node_modules/\ndist/\n';
    const withBlock = upsertBlock(original, 'x\ny', START, END);
    expect(removeBlock(withBlock, START, END).text).toBe(original);
  });

  it('round-trips an empty file', () => {
    const withBlock = upsertBlock('', 'x', START, END);
    expect(removeBlock(withBlock, START, END).text).toBe('');
  });

  it('replaces an existing block instead of duplicating it', () => {
    const once = upsertBlock('a\n', 'one', START, END);
    const twice = upsertBlock(once, 'two', START, END);
    expect(twice.split(START).length - 1).toBe(1);
    expect(twice).toContain('two');
    expect(twice).not.toContain('one');
  });
});

describe('init', () => {
  it('plans and applies on an empty repo, then is idempotent', () => {
    const dir = makeRepo('repo-empty');
    const plan = planInit(detectRepo(dir));
    expect(plan.changes.map((c) => c.path).sort()).toEqual(
      ['.agent-optimizer/config.json', '.agent-optimizer/state.db', '.gitignore'].sort(),
    );
    applyInit(dir, plan);

    expect(readConfig(dir)?.privacy.telemetry).toBe(false);
    const db = openDb(join(dir, '.agent-optimizer/state.db'));
    expect(schemaVersion(db)).toBe(1);
    db.close();
    expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toContain('.agent-optimizer/state.db');

    const again = planInit(detectRepo(dir));
    expect(again.alreadyInitialized).toBe(true);
    expect(again.changes).toHaveLength(0);
  });

  it('leaves existing AGENTS.md and CLAUDE.md untouched and keeps user .gitignore lines', () => {
    const dir = makeRepo('repo-existing-agent-files');
    const agentsBefore = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
    const claudeBefore = readFileSync(join(dir, 'CLAUDE.md'), 'utf8');

    const d = detectRepo(dir);
    expect(d.agents.find((a) => a.id === 'antigravity')?.detected).toBe(true);
    expect(d.agents.find((a) => a.id === 'claude-code')?.detected).toBe(true);

    initRepo(dir);

    expect(readFileSync(join(dir, 'AGENTS.md'), 'utf8')).toBe(agentsBefore);
    expect(readFileSync(join(dir, 'CLAUDE.md'), 'utf8')).toBe(claudeBefore);
    const gi = readFileSync(join(dir, '.gitignore'), 'utf8');
    expect(gi.startsWith('node_modules/\ndist/\n')).toBe(true);
    expect(gi).toContain(START);
  });
});

describe('uninstall', () => {
  it('leaves git status clean on an empty repo after init then uninstall', () => {
    const dir = makeRepo('repo-empty');
    initRepo(dir);
    expect(git(dir, 'status', '--porcelain').trim()).not.toBe('');

    applyUninstall(dir, planUninstall(dir));
    expect(git(dir, 'status', '--porcelain').trim()).toBe('');
    expect(existsSync(join(dir, '.agent-optimizer'))).toBe(false);
  });

  it('restores the user .gitignore byte-for-byte and keeps their agent files', () => {
    const dir = makeRepo('repo-existing-agent-files');
    const giBefore = readFileSync(join(dir, '.gitignore'), 'utf8');
    const agentsBefore = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
    initRepo(dir);

    const result = applyUninstall(dir, planUninstall(dir));
    expect(result.leftover).toEqual([]);
    expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toBe(giBefore);
    expect(readFileSync(join(dir, 'AGENTS.md'), 'utf8')).toBe(agentsBefore);
  });
});

describe('doctor', () => {
  it('reports unsupported agent files without failing', () => {
    const dir = makeRepo('repo-empty');
    writeFileSync(join(dir, '.cursorrules'), 'x');
    const checks = runDoctor(detectRepo(dir));
    expect(checks.some((c) => c.name.includes('.cursorrules'))).toBe(true);
  });
});

describe('boundaries', () => {
  it('core never imports adapters or IDE code', () => {
    for (const f of readdirSync(CORE).filter((n) => n.endsWith('.ts'))) {
      const text = readFileSync(join(CORE, f), 'utf8');
      expect(text, f).not.toMatch(/from ['"][^'"]*adapters/);
      expect(text, f).not.toMatch(/vscode/i);
    }
  });
});
