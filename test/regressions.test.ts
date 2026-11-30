import { describe, expect, it } from 'vitest';
import { gatherCandidates } from '../src/core/context/candidates.js';
import { evaluateCriteria, recordCommand } from '../src/core/verify.js';
import { listEvidence } from '../src/core/store.js';
import type { TaskSpec } from '../src/core/task-spec.js';
import { compileWith, initRepo, makeRepo, startTask } from './helpers.js';

describe('regressions found by the console run', () => {
  it("never lists the tool's own .agent-optimizer files as context", () => {
    const dir = makeRepo('repo-empty');
    initRepo(dir);
    const paths = gatherCandidates(dir, 'config tasks state settings', ['src/index.ts']).map((c) => c.path);
    expect(paths.filter((p) => p.startsWith('.agent-optimizer/'))).toEqual([]);
  });

  it('a test run that exits 0 but ran zero tests is unverified, not met', () => {
    const dir = makeRepo('repo-empty');
    initRepo(dir);
    const { db, taskId, specPath } = startTask(dir, 'make the tests pass');
    const spec: TaskSpec = {
      id: taskId,
      request: 'make the tests pass',
      goal: 'Run the tests',
      scope: ['src/index.ts'],
      nonGoals: [],
      constraints: [],
      assumptions: [],
      requirements: [],
      acceptanceCriteria: [{ id: 'ac1', text: 'npm test passes', evidence: 'test' }],
      verificationCommands: ['npm test'],
      risk: 'low',
      state: 'ready',
    };
    expect(compileWith(dir, db, specPath, spec).ok).toBe(true);
    // repo-empty has no test files, so `node --test` exits 0 having run zero tests.
    const rec = recordCommand(dir, db, taskId, 'npm test');
    expect(rec.exitCode).toBe(0);
    const res = evaluateCriteria(dir, spec, listEvidence(db, taskId));
    expect(res[0].status).toBe('unverified');
    expect(res[0].evidence).toMatch(/ran no tests/);
    db.close();
  });
});
