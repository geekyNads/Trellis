import { detectRepo, findGitRoot } from '../../core/detect.js';
import { applyInit, planInit } from '../../core/init.js';
import { confirm, renderInitPlan } from '../approve.js';

export async function runInit(cwd: string, flags: { yes: boolean }): Promise<number> {
  const root = findGitRoot(cwd);
  if (!root) {
    console.error('agent-optimizer: not inside a git repository. Run `git init` first.');
    return 1;
  }
  const detection = detectRepo(root);
  const plan = planInit(detection);

  console.log(`Repository: ${root}`);
  console.log(`Languages: ${detection.languages.join(', ') || 'none detected'}`);
  console.log(`Agents: ${detection.agents.filter((a) => a.detected).map((a) => a.id).join(', ') || 'none detected'}`);
  if (plan.alreadyInitialized) {
    console.log('Already initialized. Nothing to change.');
    return 0;
  }

  console.log(renderInitPlan(plan.changes, true));
  if (!flags.yes && !process.stdin.isTTY) {
    console.error('Not approved: run interactively or pass --yes to apply these changes.');
    return 2;
  }
  if (!(await confirm('Apply these changes?', flags.yes))) {
    console.log('Cancelled. No files were changed.');
    return 0;
  }

  applyInit(root, plan);
  console.log('Initialized. Run `agent-optimizer doctor` to check.');
  return 0;
}
