import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateSpec, type TaskSpec } from '../src/core/task-spec.js';
import { getTask } from '../src/core/store.js';
import { FIXTURES, GOLDEN, compileWith, goldenSpec, initRepo, makeRepo, readJson, startTask } from './helpers.js';

const REPO = join(FIXTURES, 'repo-empty');
const GOLDEN_FILES = ['01-vague-feature.json', '02-rename.json', '03-bugfix.json', '04-performance.json', '05-ui-clarify.json'];

describe('golden TaskSpecs (MVP A5, A6)', () => {
  for (const file of GOLDEN_FILES) {
    it(`${file} is valid`, () => {
      const spec = readJson<TaskSpec>(join(GOLDEN, file));
      expect(validateSpec(spec, REPO)).toEqual([]);
    });
  }
});

describe('validator rejects bad specs', () => {
  const base = () => readJson<TaskSpec>(join(GOLDEN, '02-rename.json'));

  it('rejects a scope path that does not exist', () => {
    const s = { ...base(), scope: ['src/nope.ts'] };
    expect(validateSpec(s, REPO).join(' ')).toMatch(/scope path does not exist/);
  });
  it('rejects a verification command not in package.json or config', () => {
    const s = { ...base(), verificationCommands: ['rm -rf /'] };
    expect(validateSpec(s, REPO).join(' ')).toMatch(/verification command not allowed/);
  });
  it('rejects a goal over 200 characters', () => {
    const s = { ...base(), goal: 'x'.repeat(201) };
    expect(validateSpec(s, REPO).join(' ')).toMatch(/200 characters/);
  });
  it('rejects a clarifying question unless the state is clarifying', () => {
    const s = { ...base(), clarifyingQuestion: 'which one?' };
    expect(validateSpec(s, REPO).join(' ')).toMatch(/clarifyingQuestion/);
  });
  it('rejects an unknown evidence kind', () => {
    const s = { ...base(), acceptanceCriteria: [{ id: 'ac1', text: 'x', evidence: 'vibes' }] };
    expect(validateSpec(s, REPO).join(' ')).toMatch(/evidence must be one of/);
  });
});

describe('compile end to end', () => {
  it('compiles a spec from a brief and stores it as ready', () => {
    const dir = makeRepo('repo-empty');
    initRepo(dir);
    const req = 'rename add to sum everywhere';
    const { db, taskId, specPath } = startTask(dir, req);
    const res = compileWith(dir, db, specPath, goldenSpec('02-rename.json', taskId, req));
    expect(res.ok).toBe(true);
    expect(getTask(db, taskId)?.state).toBe('ready');
    db.close();
    expect(readFileSync(join(dir, '.agent-optimizer/tasks', `${taskId}.json`), 'utf8')).toContain(taskId);
  });

  it('never lets the agent set completed', () => {
    const dir = makeRepo('repo-empty');
    initRepo(dir);
    const req = 'rename add to sum everywhere';
    const { db, taskId, specPath } = startTask(dir, req);
    const res = compileWith(dir, db, specPath, { ...goldenSpec('02-rename.json', taskId, req), state: 'completed' });
    expect(res.ok && res.state).toBe('ready');
    db.close();
  });

  it('rejects a spec whose request text was changed', () => {
    const dir = makeRepo('repo-empty');
    initRepo(dir);
    const { db, taskId, specPath } = startTask(dir, 'rename add to sum everywhere');
    const res = compileWith(dir, db, specPath, goldenSpec('02-rename.json', taskId, 'something else'));
    expect(res.ok).toBe(false);
    db.close();
  });
});
