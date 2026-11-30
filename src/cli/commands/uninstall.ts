import { findGitRoot } from '../../core/detect.js';
import { applyUninstall, planUninstall } from '../../core/uninstall.js';
import { confirm, renderUninstallPlan } from '../approve.js';

export async function runUninstall(cwd: string, flags: { yes: boolean }): Promise<number> {
  const root = findGitRoot(cwd);
  if (!root) {
    console.error('agent-optimizer: not inside a git repository.');
    return 1;
  }
  const plan = planUninstall(root);
  if (!plan.hasManifest) {
    console.log('Nothing to uninstall: no .agent-optimizer/manifest.json found.');
    return 0;
  }

  console.log(renderUninstallPlan(plan.changes));
  if (!flags.yes && !process.stdin.isTTY) {
    console.error('Not approved: run interactively or pass --yes.');
    return 2;
  }
  if (!(await confirm('Remove these files and blocks?', flags.yes))) {
    console.log('Cancelled. No files were changed.');
    return 0;
  }

  const result = applyUninstall(root, plan);
  console.log('Uninstalled.');
  if (result.leftover.length) {
    console.log('Kept files we did not create:');
    for (const f of result.leftover) console.log(`  ${f}`);
  }
  return 0;
}
