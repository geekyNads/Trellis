// Task commands: compile, context, record, verify, status, handoff. Output is plain text or JSON for the agent to read.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import type { DatabaseSync } from 'node:sqlite';
import { buildBrief, compileSpec, configuredBudget } from '../../core/compile.js';
import { findGitRoot } from '../../core/detect.js';
import { gatherCandidates } from '../../core/context/candidates.js';
import { buildBundle } from '../../core/context/bundle.js';
import { checkHandoff, writeHandoff } from '../../core/handoff.js';
import { activeTask, addContextRequest, getTask, latestTask, listTasks, openStore, saveContext, type TaskRow } from '../../core/store.js';
import { recordCommand, verifyTask } from '../../core/verify.js';

function requireRoot(cwd: string): string {
  const root = findGitRoot(cwd);
  if (!root) throw new Error('not inside a git repository');
  return root;
}

function resolveTask(db: DatabaseSync, id: string | undefined): TaskRow {
  const task = id ? getTask(db, id) : activeTask(db) ?? latestTask(db);
  if (!task) throw new Error(id ? `unknown task: ${id}` : 'no active task; run compile --request first');
  return task;
}

export function runCompile(cwd: string, argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: { request: { type: 'string' }, spec: { type: 'string' }, brief: { type: 'boolean' } },
    strict: true,
  });
  const root = requireRoot(cwd);
  const db = openStore(root);
  try {
    if (values.spec) {
      const res = compileSpec(root, db, values.spec);
      console.log(JSON.stringify(res.ok ? { ok: true, taskId: res.task.id, state: res.state } : { ok: false, errors: res.errors }, null, 2));
      return res.ok ? 0 : 1;
    }
    if (values.request) {
      console.log(JSON.stringify(buildBrief(root, db, values.request), null, 2));
      return 0;
    }
    console.error('usage: compile --request "<text>"  |  compile --spec <path>');
    return 2;
  } finally {
    db.close();
  }
}

export function runContext(cwd: string, argv: string[]): number {
  const { values } = parseArgs({
    args: argv,
    options: { task: { type: 'string' }, 'request-more': { type: 'string' }, why: { type: 'string' } },
    strict: true,
  });
  const root = requireRoot(cwd);
  const db = openStore(root);
  try {
    const task = resolveTask(db, values.task);
    if (values['request-more']) {
      if (!values.why) throw new Error('--why is required with --request-more');
      addContextRequest(db, task.id, values['request-more'], values.why);
      console.log(`recorded request for ${values['request-more']}`);
      return 0;
    }
    const items = buildBundle(gatherCandidates(root, task.request, task.spec?.scope ?? []), configuredBudget(root));
    saveContext(db, task.id, items);
    for (const i of items) {
      if (i.reason.startsWith('excluded:')) console.log(`${i.reason}  ${i.path}`);
      else console.log(`${i.included ? 'in ' : 'out'}  ${i.score}  ${i.path}  ~${i.tokens} tok  — ${i.reason}`);
    }
    return 0;
  } finally {
    db.close();
  }
}

export function runRecord(cwd: string, argv: string[]): number {
  const dash = argv.indexOf('--');
  const own = dash >= 0 ? argv.slice(0, dash) : argv;
  const cmd = dash >= 0 ? argv.slice(dash + 1) : [];
  const { values } = parseArgs({ args: own, options: { task: { type: 'string' } }, strict: true });
  if (cmd.length === 0) {
    console.error('usage: record [--task <id>] -- <command>');
    return 2;
  }
  const root = requireRoot(cwd);
  const db = openStore(root);
  try {
    const task = resolveTask(db, values.task);
    const r = recordCommand(root, db, task.id, cmd.join(' '));
    console.log(`${r.command} → exit ${r.exitCode} (${r.kind}) recorded for ${task.id}`);
    if (r.excerpt.trim()) console.log(r.excerpt.trimEnd().split('\n').slice(-15).join('\n'));
    return r.exitCode;
  } finally {
    db.close();
  }
}

export function runVerify(cwd: string, argv: string[]): number {
  const { values } = parseArgs({ args: argv, options: { task: { type: 'string' } }, strict: true });
  const root = requireRoot(cwd);
  const db = openStore(root);
  try {
    const task = resolveTask(db, values.task);
    const res = verifyTask(root, db, task.id);
    for (const c of res.criteria) console.log(`[${c.status}] ${c.text} — ${c.evidence}`);
    console.log(res.complete ? `Completed: every criterion met (${task.id}).` : `Not complete: ${task.id} stays in verifying.`);
    return res.complete ? 0 : 1;
  } finally {
    db.close();
  }
}

export function runStatus(cwd: string): number {
  const root = requireRoot(cwd);
  const db = openStore(root);
  try {
    const active = activeTask(db)?.id;
    const tasks = listTasks(db);
    if (tasks.length === 0) console.log('No tasks yet. Run compile --request "<text>" --brief.');
    for (const t of tasks) {
      console.log(`${t.id === active ? '*' : ' '} ${t.id}  ${t.state.padEnd(10)}  ${t.request.slice(0, 60)}`);
    }
    return 0;
  } finally {
    db.close();
  }
}

export function runHandoff(cwd: string, argv: string[]): number {
  const { values } = parseArgs({ args: argv, options: { task: { type: 'string' }, check: { type: 'string' } }, strict: true });
  const root = requireRoot(cwd);
  if (values.check) {
    const problems = checkHandoff(readFileSync(values.check, 'utf8'));
    if (problems.length === 0) console.log('handoff OK');
    else for (const p of problems) console.log(p);
    return problems.length ? 1 : 0;
  }
  const db = openStore(root);
  try {
    const task = resolveTask(db, values.task);
    console.log(writeHandoff(root, db, task.id));
    return 0;
  } finally {
    db.close();
  }
}
