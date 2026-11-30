// Benchmark report from raw run results. Does not run agents. Savings are claimed only when completion does not drop
// and token numbers exist; otherwise the report says "not measured" (blueprint §14, §16).

export type Arm = 'baseline' | 'optimized';
export type TokenSource = 'measured' | 'estimated' | 'unmeasured';

export interface RunResult {
  task: string;
  fixture: string;
  arm: Arm;
  completed: boolean;
  tokens: number | null;
  tokenSource: TokenSource;
  retries: number;
}

export interface ArmSummary {
  arm: Arm;
  runs: number;
  completionRate: number; // 0..1
  medianTokens: number | null;
  minTokens: number | null;
  maxTokens: number | null;
  medianRetries: number;
}

export interface Report {
  baseline: ArmSummary;
  optimized: ArmSummary;
  savingsPct: number | null;
  savingsClaimable: boolean;
  reason: string;
  sources: Record<TokenSource, number>;
  markdown: string;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function summarizeArm(results: RunResult[], arm: Arm): ArmSummary {
  const rows = results.filter((r) => r.arm === arm);
  const tokens = rows.map((r) => r.tokens).filter((t): t is number => t !== null);
  return {
    arm,
    runs: rows.length,
    completionRate: rows.length ? rows.filter((r) => r.completed).length / rows.length : 0,
    medianTokens: median(tokens),
    minTokens: tokens.length ? Math.min(...tokens) : null,
    maxTokens: tokens.length ? Math.max(...tokens) : null,
    medianRetries: median(rows.map((r) => r.retries)) ?? 0,
  };
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const num = (x: number | null) => (x === null ? 'not measured' : Math.round(x).toLocaleString('en-US'));

export function buildReport(results: RunResult[]): Report {
  const baseline = summarizeArm(results, 'baseline');
  const optimized = summarizeArm(results, 'optimized');

  const sources: Record<TokenSource, number> = { measured: 0, estimated: 0, unmeasured: 0 };
  for (const r of results) sources[r.tokenSource] += 1;

  let savingsPct: number | null = null;
  let savingsClaimable = false;
  let reason: string;
  if (baseline.runs === 0 || optimized.runs === 0) {
    reason = 'need both baseline and optimized runs';
  } else if (baseline.medianTokens === null || optimized.medianTokens === null) {
    reason = 'token usage not measured; no savings claim';
  } else if (optimized.completionRate < baseline.completionRate) {
    savingsPct = ((baseline.medianTokens - optimized.medianTokens) / baseline.medianTokens) * 100;
    reason = `completion rate dropped (${pct(baseline.completionRate)} → ${pct(optimized.completionRate)}); savings not claimable`;
  } else {
    savingsPct = ((baseline.medianTokens - optimized.medianTokens) / baseline.medianTokens) * 100;
    savingsClaimable = savingsPct > 0;
    reason = savingsClaimable ? 'completion held and token median fell' : 'optimized tokens were not lower; no savings';
  }

  const row = (s: ArmSummary) =>
    `| ${s.arm} | ${s.runs} | ${pct(s.completionRate)} | ${num(s.medianTokens)} | ${num(s.minTokens)}–${num(s.maxTokens)} | ${s.medianRetries} |`;
  const markdown = [
    '# Benchmark report',
    '',
    '| Arm | Runs | Completion | Median tokens | Range | Median retries |',
    '|---|---|---|---|---|---|',
    row(baseline),
    row(optimized),
    '',
    `Token sources: ${sources.measured} measured, ${sources.estimated} estimated, ${sources.unmeasured} not measured.`,
    '',
    savingsPct === null ? 'Savings: not measured.' : `Savings (median tokens): ${savingsPct.toFixed(1)}%.`,
    `Claim: ${savingsClaimable ? 'allowed' : 'not allowed'} — ${reason}.`,
    '',
  ].join('\n');

  return { baseline, optimized, savingsPct, savingsClaimable, reason, sources, markdown };
}
