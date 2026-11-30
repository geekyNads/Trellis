import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { buildReport, type RunResult } from '../../core/benchmark.js';
import { packageRoot } from '../../adapters/adapter.js';

export function runBenchmark(argv: string[]): number {
  const [sub, ...rest] = argv;
  if (sub === 'tasks') {
    process.stdout.write(readFileSync(join(packageRoot(), 'benchmark', 'tasks.json'), 'utf8'));
    return 0;
  }
  if (sub === 'report') {
    const { values, positionals } = parseArgs({ args: rest, options: { out: { type: 'string' } }, allowPositionals: true, strict: true });
    if (!positionals[0]) {
      console.error('usage: benchmark report <results.json> [--out report.md]');
      return 2;
    }
    const results = JSON.parse(readFileSync(positionals[0], 'utf8')) as RunResult[];
    if (!Array.isArray(results)) throw new Error('results file must be a JSON array of runs');
    const report = buildReport(results);
    if (values.out) writeFileSync(values.out, report.markdown, 'utf8');
    else process.stdout.write(report.markdown);
    return 0;
  }
  console.error('usage: benchmark tasks | benchmark report <results.json> [--out file]');
  return 2;
}
