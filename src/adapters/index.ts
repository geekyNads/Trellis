import type { Adapter } from './adapter.js';
import { antigravity } from './antigravity.js';
import { claudeCode } from './claude-code.js';

export const adapters: Adapter[] = [antigravity, claudeCode];

export function getAdapter(id: string): Adapter | undefined {
  return adapters.find((a) => a.id === id);
}
