// Reads and writes .agent-optimizer/config.json. Shareable settings only; no secrets.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const STATE_DIR = '.agent-optimizer';
export const CONFIG_FILE = 'config.json';

export interface Config {
  version: 1;
  mode: 'local-first';
  optimization: {
    policy: 'balanced';
    maxContextItems: number;
    maxTokens: number;
    adaptiveCompilation: boolean;
    askOnCriticalAmbiguity: boolean;
  };
  memory: { enabled: boolean; store: 'sqlite'; retainSessionLogs: boolean };
  adapters: { antigravity: boolean; 'claude-code': boolean };
  // Verification commands the CLI may run via `record`, besides package.json scripts.
  allowedVerificationCommands: string[];
  privacy: { telemetry: false; remoteCompilation: 'never' };
}

export function defaultConfig(adapters: Config['adapters']): Config {
  return {
    version: 1,
    mode: 'local-first',
    optimization: {
      policy: 'balanced',
      maxContextItems: 24,
      maxTokens: 12000,
      adaptiveCompilation: true,
      askOnCriticalAmbiguity: true,
    },
    memory: { enabled: true, store: 'sqlite', retainSessionLogs: true },
    adapters,
    allowedVerificationCommands: [],
    privacy: { telemetry: false, remoteCompilation: 'never' },
  };
}

export function serializeConfig(config: Config): string {
  return JSON.stringify(config, null, 2) + '\n';
}

export function readConfig(root: string): Config | null {
  const path = join(root, STATE_DIR, CONFIG_FILE);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf8')) as Config;
}
