// Ranks candidates and applies the budget. Output is paths and reasons, not contents.
import type { Candidate } from './candidates.js';

export interface BundleItem {
  path: string;
  score: number;
  reason: string;
  tokens: number; // estimate: chars / 4
  included: boolean;
}

export interface Budget {
  maxItems: number;
  maxTokens: number;
}

export function estimateTokens(text: string | null): number {
  return text ? Math.ceil(text.length / 4) : 0;
}

export function buildBundle(candidates: Candidate[], budget: Budget): BundleItem[] {
  const ranked = [...candidates].sort((a, b) => b.score - a.score || a.path.length - b.path.length || a.path.localeCompare(b.path));
  const out: BundleItem[] = [];
  let items = 0;
  let tokens = 0;

  for (const c of ranked) {
    if (c.exclusion) {
      out.push({ path: c.path, score: c.score, reason: c.exclusion, tokens: 0, included: false });
      continue;
    }
    const t = estimateTokens(c.text);
    const fits = items < budget.maxItems && tokens + t <= budget.maxTokens;
    if (fits) {
      items += 1;
      tokens += t;
    }
    out.push({ path: c.path, score: c.score, reason: c.reasons.join('; '), tokens: t, included: fits });
  }
  return out;
}
