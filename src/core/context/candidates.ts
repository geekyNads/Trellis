// Candidate discovery: git file list, path and symbol match, imports, tests, working-tree changes. Lexical only (no embeddings).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { contentExclusion, pathExclusion } from './exclude.js';

export interface Candidate {
  path: string;
  score: number;
  reasons: string[];
  text: string | null; // null when excluded or unreadable
  exclusion: string | null; // excluded:* label, if any
}

const STOPWORDS = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'make', 'add', 'use', 'from', 'into', 'your', 'our', 'not', 'all', 'any', 'can', 'should', 'would', 'please', 'it', 'its', 'of', 'to', 'in', 'on', 'is', 'be', 'a', 'an']);

export function terms(text: string): string[] {
  return [...new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !STOPWORDS.has(t)))];
}

export function listFiles(root: string): string[] {
  const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' });
  return out.split('\n').filter(Boolean);
}

export function changedFiles(root: string): string[] {
  try {
    const out = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
    return out
      .split('\n')
      .filter(Boolean)
      .map((l) => l.slice(3).trim());
  } catch {
    return [];
  }
}

const SYMBOL_RE = /(?:export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|interface|type|enum)\s+|\bdef\s+|\bfunc\s+|\bclass\s+|\bfn\s+|\bstruct\s+)([A-Za-z_][A-Za-z0-9_]*)/g;
const IMPORT_RE = /(?:from\s+|require\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g;
const TEST_RE = /\.(test|spec)\.[a-z]+$/;

function resolveImport(root: string, fromFile: string, spec: string, known: Set<string>): string | null {
  const base = normalize(join(dirname(fromFile), spec));
  const tries = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`, `${base}/index.ts`, `${base}/index.js`];
  for (const t of tries) {
    if (known.has(t)) return t;
  }
  return existsSync(join(root, base)) ? base : null;
}

export function gatherCandidates(root: string, request: string, scope: string[]): Candidate[] {
  const files = listFiles(root);
  const known = new Set(files);
  const reqTerms = terms(request);
  const scopeTerms = scope.flatMap((s) => terms(s));
  const allTerms = [...new Set([...reqTerms, ...scopeTerms])];
  const changed = new Set(changedFiles(root));

  const byPath = new Map<string, Candidate>();
  for (const path of files) {
    if (path.startsWith('.agent-optimizer/')) continue; // our own state is never context
    const c: Candidate = { path, score: 0, reasons: [], text: null, exclusion: pathExclusion(path) };
    byPath.set(path, c);

    if (c.exclusion) {
      // Named-secret or ignored file: only surface it if the task names it, so the agent knows it was skipped.
      if (allTerms.some((t) => path.toLowerCase().includes(t))) {
        c.score = 1;
        c.reasons.push(`matches task terms but ${c.exclusion}`);
      }
      continue;
    }

    const lowered = path.toLowerCase();
    const hits = allTerms.filter((t) => lowered.includes(t));
    if (hits.length) {
      c.score += hits.length * 2;
      c.reasons.push(`path matches ${hits.map((h) => `"${h}"`).join(', ')}`);
    }
    if (scope.some((s) => path === s || path.startsWith(s.replace(/\/$/, '') + '/'))) {
      c.score += 5;
      c.reasons.push('in scope');
    }
    if (changed.has(path)) {
      c.score += 1;
      c.reasons.push('changed in working tree');
    }

    const abs = join(root, path);
    const content = contentExclusion(abs);
    if (content.reason) {
      c.exclusion = content.reason;
      c.score = 0;
      c.reasons = [];
      if (hits.length) {
        c.score = 1;
        c.reasons.push(`matches task terms but ${content.reason}`);
      }
      continue;
    }
    c.text = content.text;

    if (c.text) {
      for (const m of c.text.matchAll(SYMBOL_RE)) {
        const name = m[1].toLowerCase();
        if (allTerms.some((t) => name.includes(t))) {
          c.score += 2;
          c.reasons.push(`defines ${m[1]}`);
          break;
        }
      }
    }
  }

  // Imports: a file imported by a relevant file becomes relevant, and vice versa for test files.
  const relevant = [...byPath.values()].filter((c) => c.score > 0 && c.text);
  for (const c of relevant) {
    for (const m of c.text!.matchAll(IMPORT_RE)) {
      const target = resolveImport(root, c.path, m[1], known);
      const t = target ? byPath.get(target) : undefined;
      if (t && !t.exclusion && t.path !== c.path) {
        t.score += 2;
        t.reasons.push(`imported by ${c.path}`);
      }
    }
  }
  for (const c of [...byPath.values()]) {
    if (!TEST_RE.test(c.path)) continue;
    const stem = c.path.replace(TEST_RE, '').split('/').pop()!;
    for (const other of byPath.values()) {
      if (other.score > 0 && other.path !== c.path && other.path.split('/').pop()!.replace(/\.[a-z]+$/, '') === stem) {
        c.score += 2;
        c.reasons.push(`tests ${other.path}`);
        break;
      }
    }
  }

  return [...byPath.values()].filter((c) => c.score > 0 || c.exclusion);
}
