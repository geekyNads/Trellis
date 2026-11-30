import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkHandoff, writeHandoff } from '../src/core/handoff.js';
import { compileWith, goldenSpec, initRepo, makeRepo, startTask } from './helpers.js';

describe('handoff (MVP A10, A11)', () => {
  it('writes every required section and labels unverified criteria', () => {
    const dir = makeRepo('repo-empty');
    initRepo(dir);
    const req = 'add a subtract helper and make sure it is tested';
    const { db, taskId, specPath } = startTask(dir, req);
    compileWith(dir, db, specPath, goldenSpec('01-vague-feature.json', taskId, req));

    const path = writeHandoff(dir, db, taskId);
    const text = readFileSync(path, 'utf8');
    db.close();

    expect(checkHandoff(text)).toEqual([]);
    expect(text).toContain(`TASK: ${taskId}`);
    expect(text).toMatch(/UNVERIFIED:\n- npm test passes/);
    expect(text).toMatch(/VERIFIED:\n- none/);
    expect(text).toContain('STATUS: ready');
  });

  it('checkHandoff reports missing and out-of-order sections', () => {
    expect(checkHandoff('TASK: x\nSTATUS: ready\nGOAL: y\n').join(' ')).toMatch(/missing section VERIFIED/);
    const reordered = 'GOAL: y\nTASK: x\nSTATUS: ready\n';
    expect(checkHandoff(reordered).join(' ')).toMatch(/out of order/);
  });
});
