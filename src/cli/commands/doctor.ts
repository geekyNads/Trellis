import { detectRepo, findGitRoot } from '../../core/detect.js';
import { runDoctor } from '../../core/doctor.js';

export function runDoctorCommand(cwd: string): number {
  const root = findGitRoot(cwd);
  if (!root) {
    console.log('warn  git repository: not inside a git repository');
    return 0; // doctor never fails setup
  }
  for (const c of runDoctor(detectRepo(root))) {
    console.log(`${c.status.padEnd(5)} ${c.name}: ${c.detail}`);
  }
  return 0;
}
