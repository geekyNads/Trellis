import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

function allTs(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? allTs(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []));
}

describe('privacy boundaries (MVP A15)', () => {
  it('the source makes no network calls', () => {
    const offenders = allTs(SRC).filter((f) => /\bfetch\s*\(|https?:\/\/|node:https?|node:net\b|node:dgram|XMLHttpRequest/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
