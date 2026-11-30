// .agent-optimizer/manifest.json: every file we created or changed, so uninstall removes only those.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STATE_DIR } from './config.js';

export type ManifestEntry =
  | { path: string; kind: 'created' }
  | { path: string; kind: 'managed-block'; createdFile: boolean; start: string; end: string; backup?: string }
  | { path: string; kind: 'managed-file'; createdFile: boolean; backup?: string };

export interface Manifest {
  version: 1;
  entries: ManifestEntry[];
}

export const MANIFEST_FILE = 'manifest.json';

export function manifestPath(root: string): string {
  return join(root, STATE_DIR, MANIFEST_FILE);
}

export function readManifest(root: string): Manifest | null {
  const path = manifestPath(root);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf8')) as Manifest;
}
