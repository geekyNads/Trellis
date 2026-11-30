import { runDoctorCommand } from './commands/doctor.js';
import { runInit } from './commands/init.js';
import { runUninstall } from './commands/uninstall.js';

const PENDING: Record<string, string> = {
  compile: 'Phase 2',
  context: 'Phase 3',
  handoff: 'Phase 4',
  adapter: 'Phase 4',
  record: 'Phase 5',
  verify: 'Phase 5',
  status: 'Phase 5',
  benchmark: 'Phase 6',
};

const HELP = `agent-optimizer — local layer for AI coding agents (placeholder name)

Usage:
  agent-optimizer init [--yes]     plan and create local state (shows changes first)
  agent-optimizer doctor           read-only health check
  agent-optimizer uninstall [--yes] remove only what init created
  agent-optimizer --help

Not yet implemented: ${Object.keys(PENDING).join(', ')}.
`;

export async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  const flags = { yes: rest.includes('--yes') };
  const cwd = process.cwd();

  if (!command || command === '--help' || command === '-h') {
    console.log(HELP);
    return 0;
  }
  switch (command) {
    case 'init':
      return runInit(cwd, flags);
    case 'doctor':
      return runDoctorCommand(cwd);
    case 'uninstall':
      return runUninstall(cwd, flags);
    default:
      if (PENDING[command]) {
        console.error(`agent-optimizer: "${command}" is not yet implemented (${PENDING[command]}).`);
        return 1;
      }
      console.error(`agent-optimizer: unknown command "${command}".\n`);
      console.log(HELP);
      return 1;
  }
}
