// Adapter interface and template loading. Adapters import core; core never imports adapters.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FileWrite } from '../core/apply.js';
import type { Check } from '../core/doctor.js';

export const BLOCK_START = '<!-- agent-optimizer:start -->';
export const BLOCK_END = '<!-- agent-optimizer:end -->';

export interface Adapter {
  id: 'antigravity' | 'claude-code';
  label: string;
  // Read-only: returns the exact writes the install would make.
  plan(root: string): FileWrite[];
  // Read-only: reports whether the installed files and block are present.
  check(root: string): Check[];
}

// Package root = the directory that holds package.json, whether we run from src/ or dist/.
export function packageRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  while (!existsSync(join(dir, 'package.json'))) {
    const parent = dirname(dir);
    if (parent === dir) throw new Error('cannot find package root');
    dir = parent;
  }
  return dir;
}

export interface TemplateFile {
  rel: string; // path relative to the template folder, with forward slashes
  text: string;
}

export function templateFiles(folder: string): TemplateFile[] {
  const base = join(packageRoot(), 'templates', folder);
  const out: TemplateFile[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push({ rel: relative(base, p).split('\\').join('/'), text: readFileSync(p, 'utf8') });
    }
  };
  walk(base);
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

export function templateText(folder: string, name: string): string {
  return readFileSync(join(packageRoot(), 'templates', folder, name), 'utf8');
}
