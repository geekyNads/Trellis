import { describe, expect, it } from 'vitest';
import { buildReport, type RunResult } from '../src/core/benchmark.js';

const run = (arm: 'baseline' | 'optimized', tokens: number | null, completed: boolean, source: RunResult['tokenSource'] = 'measured'): RunResult => ({
  task: 't',
  fixture: 'repo-empty',
  arm,
  completed,
  tokens,
  tokenSource: source,
  retries: 0,
});

describe('benchmark report (MVP A16 rules)', () => {
  it('claims savings when completion holds and median tokens fall', () => {
    const r = buildReport([run('baseline', 1000, true), run('baseline', 1200, true), run('optimized', 700, true), run('optimized', 800, true)]);
    expect(r.savingsClaimable).toBe(true);
    expect(r.savingsPct).toBeCloseTo(((1100 - 750) / 1100) * 100, 5);
    expect(r.markdown).toMatch(/Claim: allowed/);
  });

  it('does not claim savings when completion drops, even if tokens fall', () => {
    const r = buildReport([run('baseline', 1000, true), run('optimized', 500, false)]);
    expect(r.savingsClaimable).toBe(false);
    expect(r.reason).toMatch(/completion rate dropped/);
  });

  it('says not measured when tokens are unmeasured', () => {
    const r = buildReport([run('baseline', null, true, 'unmeasured'), run('optimized', 500, true)]);
    expect(r.savingsPct).toBeNull();
    expect(r.markdown).toMatch(/not measured/);
    expect(r.savingsClaimable).toBe(false);
  });
});
