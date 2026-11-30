// Handoff: a working summary built from recorded state. Claims without evidence go under UNVERIFIED.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { STATE_DIR } from './config.js';
import { changedFiles } from './context/candidates.js';
import { getTask, listContext, listEvidence } from './store.js';
import { evaluateCriteria, type CriterionResult } from './verify.js';
import { redact } from './secrets.js';

export const REQUIRED_SECTIONS = ['TASK:', 'STATUS:', 'GOAL:', 'VERIFIED:', 'UNVERIFIED:', 'FILES CHANGED:', 'FILES READ (context):', 'DECISIONS:', 'NEXT:', 'RISKS:'];

export function writeHandoff(root: string, db: DatabaseSync, taskId: string): string {
  const task = getTask(db, taskId);
  if (!task) throw new Error(`unknown task: ${taskId}`);
  const spec = task.spec;
  const goal = spec?.goal ?? task.request;
  const criteria: CriterionResult[] = spec ? evaluateCriteria(root, spec, listEvidence(db, taskId)) : [];

  const verified = criteria.filter((c) => c.status === 'met');
  const unverified = criteria.filter((c) => c.status !== 'met');
  const changed = changedFiles(root);
  const context = listContext(db, taskId).filter((c) => !c.reason.includes('[not included]') && !c.reason.startsWith('excluded:'));
  const decisionsPath = join(root, STATE_DIR, 'decisions.md');
  const decisions = existsSync(decisionsPath) ? readFileSync(decisionsPath, 'utf8').trim() : '';

  const list = (items: string[], empty = '- none') => (items.length ? items.map((i) => `- ${i}`).join('\n') : empty);
  const next = [
    ...(spec?.requirements ?? []).map((r) => `${r}`),
    ...unverified.map((c) => `verify: ${c.text} (${c.status})`),
  ];
  const risks = [`risk: ${spec?.risk ?? 'unknown'}`, ...(spec?.assumptions ?? []).map((a) => `assumption: ${a}`)];

  const body = [
    `TASK: ${taskId} — ${goal}`,
    `STATUS: ${task.state}`,
    `GOAL: ${goal}`,
    '',
    'VERIFIED:',
    list(verified.map((c) => `${c.text} — evidence: ${c.evidence}`)),
    '',
    'UNVERIFIED:',
    list(unverified.map((c) => `${c.text} — ${c.evidence}`)),
    '',
    'FILES CHANGED:',
    list(changed),
    '',
    'FILES READ (context):',
    list(context.map((c) => c.path), '- none recorded'),
    '',
    'DECISIONS:',
    decisions ? decisions : '- none recorded',
    '',
    'NEXT:',
    next.length ? next.map((n, i) => `${i + 1}. ${n}`).join('\n') : '1. none',
    '',
    'RISKS:',
    list(risks),
    '',
  ].join('\n');

  const dir = join(root, STATE_DIR, 'sessions');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `session-${taskId}.md`);
  writeFileSync(path, redact(body), 'utf8');
  return path;
}

// Returns the required sections that are missing or out of order.
export function checkHandoff(text: string): string[] {
  const problems: string[] = [];
  let at = -1;
  for (const s of REQUIRED_SECTIONS) {
    const i = text.indexOf(s);
    if (i < 0) problems.push(`missing section ${s}`);
    else if (i < at) problems.push(`section out of order: ${s}`);
    else at = i;
  }
  return problems;
}
