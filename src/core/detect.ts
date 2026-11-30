// Read-only repository inspection. Never writes.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function findGitRoot(cwd: string): string | null {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

export interface AgentDetection {
  id: 'antigravity' | 'claude-code';
  detected: boolean;
  reason: string;
}

export interface Detection {
  root: string;
  languages: string[];
  scripts: Record<string, string>;
  existingAgentFiles: string[]; // AGENTS.md, CLAUDE.md, GEMINI.md present in root
  agents: AgentDetection[];
  unsupportedAgentFiles: string[]; // reported only, never touched
}

const LANGUAGE_MARKERS: [string, string][] = [
  ['tsconfig.json', 'typescript'],
  ['package.json', 'javascript'],
  ['pyproject.toml', 'python'],
  ['setup.py', 'python'],
  ['requirements.txt', 'python'],
  ['go.mod', 'go'],
  ['Cargo.toml', 'rust'],
  ['Gemfile', 'ruby'],
];

export function detectRepo(root: string): Detection {
  const has = (p: string) => existsSync(join(root, p));

  const languages = [...new Set(LANGUAGE_MARKERS.filter(([f]) => has(f)).map(([, l]) => l))];

  let scripts: Record<string, string> = {};
  if (has('package.json')) {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts?: Record<string, string> };
    scripts = pkg.scripts ?? {};
  }

  const existingAgentFiles = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'].filter(has);

  const agents: AgentDetection[] = [
    {
      id: 'antigravity',
      detected: has('AGENTS.md') || has('GEMINI.md') || has('.agents'),
      reason: 'AGENTS.md, GEMINI.md or .agents/ present',
    },
    {
      id: 'claude-code',
      detected: has('CLAUDE.md') || has('.claude'),
      reason: 'CLAUDE.md or .claude/ present',
    },
  ];

  const unsupportedAgentFiles = ['.cursorrules', '.cursor', '.windsurfrules', '.github/copilot-instructions.md'].filter(has);

  return { root, languages, scripts, existingAgentFiles, agents, unsupportedAgentFiles };
}
