// Exclusion rules applied before any file content is read, plus content checks after.
import { readFileSync, statSync } from 'node:fs';
import { containsSecret } from '../secrets.js';

const SECRET_NAMES = [/^\.env/, /\.pem$/i, /\.key$/i, /^id_(rsa|dsa|ecdsa|ed25519)/, /^credentials/i, /^secrets?(\.|$)/i, /\.p12$/i, /\.pfx$/i];
const SKIP_DIRS = ['node_modules/', 'dist/', 'build/', '.git/', '.agent-optimizer/'];
const LOCKFILES = ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'Cargo.lock', 'poetry.lock', 'go.sum'];
export const MAX_BYTES = 200 * 1024;

// Name- and path-based exclusion. Runs before any read.
export function pathExclusion(path: string): string | null {
  const base = path.split('/').pop() ?? path;
  if (SECRET_NAMES.some((re) => re.test(base))) return 'excluded:secret';
  if (SKIP_DIRS.some((d) => path.startsWith(d) || path.includes('/' + d))) return 'excluded:ignored';
  if (LOCKFILES.includes(base)) return 'excluded:ignored';
  return null;
}

// Content-based exclusion. Runs after the size check, before the file joins any bundle.
export function contentExclusion(abs: string): { reason: string | null; text: string | null } {
  const size = statSync(abs).size;
  if (size > MAX_BYTES) return { reason: 'excluded:too-large', text: null };
  const buf = readFileSync(abs);
  if (buf.subarray(0, 8192).includes(0)) return { reason: 'excluded:binary', text: null };
  const text = buf.toString('utf8');
  if (containsSecret(text)) return { reason: 'excluded:secret', text: null };
  return { reason: null, text };
}
