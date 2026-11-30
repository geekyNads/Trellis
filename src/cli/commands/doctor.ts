import { readConfig } from '../../core/config.js';
import { detectRepo, findGitRoot } from '../../core/detect.js';
import { runDoctor, type Check } from '../../core/doctor.js';
import { adapters } from '../../adapters/index.js';

export function runDoctorCommand(cwd: string): number {
  const root = findGitRoot(cwd);
  if (!root) {
    console.log('warn  git repository: not inside a git repository');
    return 0; // doctor never fails setup
  }
  const checks: Check[] = runDoctor(detectRepo(root));
  const config = readConfig(root);
  for (const a of adapters) {
    if (config?.adapters[a.id]) checks.push(...a.check(root));
  }
  for (const c of checks) console.log(`${c.status.padEnd(5)} ${c.name}: ${c.detail}`);
  return 0;
}
