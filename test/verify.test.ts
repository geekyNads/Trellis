import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { recordCommand, verifyTask } from '../src/core/verify.js';
import { getTask, listEvidence } from '../src/core/store.js';
import type { TaskSpec } from '../src/core/task-spec.js';
import { compileWith, initRepo, makeRepo, startTask } from './helpers.js';

const PASS = 'node -e process.exit(0) test-ok';
const FAIL = 'node -e process.exit(3) test-fail';

function allowCommands(dir: string, cmds: string[]) {
  const path = join(dir, '.agent-optimizer/config.json');
  const cfg = JSON.parse(readFileSync(path, 'utf8'));
  cfg.allowedVerificationCommands = cmds;
  writeFileSync(path, JSON.stringify(cfg, null, 2));
}

function specFor(id: string, request: string, cmd: string): TaskSpec {
  return {
    id,
    request,
    goal: 'Make the test command pass',
    scope: ['src/index.ts'],
    nonGoals: [],
    constraints: [],
    assumptions: [],
    requirements: ['run the test command'],
    acceptanceCriteria: [{ id: 'ac1', text: 'tests pass', evidence: 'test' }],
    verificationCommands: [cmd],
    risk: 'low',
    state: 'ready',
  };
}

describe('record and verify (MVP A12, A13, A14)', () => {
  it('refuses a command that is not allowed', () => {
    const dir = makeRepo('repo-empty');
    initRepo(dir);
    const { db, taskId, specPath } = startTask(dir, 'make the tests pass');
    compileWith(dir, db, specPath, specFor(taskId, 'make the tests pass', PASS));
    expect(() => recordCommand(dir, db, taskId, 'rm -rf .')).toThrow(/command not allowed/);
    db.close();
  });

  it('a failing recorded test is reported not met, not complete', () => {
    const dir = makeRepo('repo-empty');
    initRepo(dir);
    allowCommands(dir, [FAIL]);
    const { db, taskId, specPath } = startTask(dir, 'make the tests pass');
    compileWith(dir, db, specPath, specFor(taskId, 'make the tests pass', FAIL));
    const rec = recordCommand(dir, db, taskId, FAIL);
    expect(rec.exitCode).toBe(3);
    const res = verifyTask(dir, db, taskId);
    expect(res.criteria[0].status).toBe('not met');
    expect(res.complete).toBe(false);
    expect(getTask(db, taskId)?.state).toBe('verifying');
    db.close();
  });

  it('a criterion with no evidence is unverified', () => {
    const dir = makeRepo('repo-empty');
    initRepo(dir);
    allowCommands(dir, [PASS]);
    const { db, taskId, specPath } = startTask(dir, 'make the tests pass');
    compileWith(dir, db, specPath, specFor(taskId, 'make the tests pass', PASS));
    const res = verifyTask(dir, db, taskId);
    expect(res.criteria[0].status).toBe('unverified');
    db.close();
  });

  it('a passing recorded test marks the task completed', () => {
    const dir = makeRepo('repo-empty');
    initRepo(dir);
    allowCommands(dir, [PASS]);
    const { db, taskId, specPath } = startTask(dir, 'make the tests pass');
    compileWith(dir, db, specPath, specFor(taskId, 'make the tests pass', PASS));
    recordCommand(dir, db, taskId, PASS);
    expect(listEvidence(db, taskId)).toHaveLength(1);
    const res = verifyTask(dir, db, taskId);
    expect(res.criteria[0].status).toBe('met');
    expect(res.complete).toBe(true);
    expect(getTask(db, taskId)?.state).toBe('completed');
    db.close();
  });
});
