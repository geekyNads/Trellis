import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildBundle } from '../src/core/context/bundle.js';
import { gatherCandidates } from '../src/core/context/candidates.js';
import { makeRepo } from './helpers.js';

describe('context engine (MVP A7, A8, A9)', () => {
  it('excludes secret files and never includes their content', () => {
    const dir = makeRepo('repo-secrets');
    const cands = gatherCandidates(dir, 'fix the dashboard config and the env loading', []);
    const byPath = new Map(cands.map((c) => [c.path, c]));

    expect(byPath.get('.env')?.exclusion).toBe('excluded:secret');
    expect(byPath.get('id_rsa')?.exclusion).toBe('excluded:secret');
    expect(byPath.get('src/leak.ts')?.exclusion).toBe('excluded:secret');
    expect(byPath.get('src/leak.ts')?.text ?? null).toBeNull();

    const bundle = buildBundle(cands, { maxItems: 24, maxTokens: 12000 });
    const included = bundle.filter((b) => b.included).map((b) => b.path);
    expect(included).not.toContain('.env');
    expect(included).not.toContain('id_rsa');
    expect(included).not.toContain('src/leak.ts');
    expect(included).toContain('src/dashboard-config.ts');
  });

  it('never lists gitignored files', () => {
    const dir = makeRepo('repo-secrets');
    writeFileSync(join(dir, '.gitignore'), 'local-dashboard.txt\n');
    writeFileSync(join(dir, 'local-dashboard.txt'), 'dashboard notes');
    const paths = gatherCandidates(dir, 'dashboard notes', []).map((c) => c.path);
    expect(paths).not.toContain('local-dashboard.txt');
  });

  it('respects the item budget and keeps reasons', () => {
    const dir = makeRepo('repo-secrets');
    const bundle = buildBundle(gatherCandidates(dir, 'dashboard config', []), { maxItems: 1, maxTokens: 12000 });
    expect(bundle.filter((b) => b.included)).toHaveLength(1);
    expect(bundle.find((b) => b.included)?.reason).toMatch(/dashboard/);
  });

  it('respects the token budget', () => {
    const dir = makeRepo('repo-secrets');
    const bundle = buildBundle(gatherCandidates(dir, 'dashboard config', []), { maxItems: 24, maxTokens: 1 });
    expect(bundle.filter((b) => b.included)).toHaveLength(0);
  });
});
