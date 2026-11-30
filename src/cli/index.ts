import { runAdapter } from './commands/adapter.js';
import { runBenchmark } from './commands/benchmark.js';
import { runDoctorCommand } from './commands/doctor.js';
import { runInit } from './commands/init.js';
import { runCompile, runContext, runHandoff, runRecord, runStatus, runVerify } from './commands/task.js';
import { runUninstall } from './commands/uninstall.js';

const HELP = `agent-optimizer — local layer for AI coding agents (placeholder name)

Setup
  init [--yes]                       plan and create local state (shows changes first)
  adapter <antigravity|claude-code> [--yes]  install the agent's rules, workflows and skills
  doctor                             read-only health check
  uninstall [--yes]                  remove only what we created or changed

Tasks
  compile --request "<text>" --brief   deterministic brief for the agent (JSON)
  compile --spec <path>                validate and save a TaskSpec (JSON)
  context [--task <id>]                ranked context bundle with reasons
  context --request-more <path> --why "<reason>"
  record [--task <id>] -- <command>    run an allowed verification command, store exit code
  verify [--task <id>]                 check criteria against evidence (exit 0 only if all met)
  handoff [--task <id>]                write sessions/session-<id>.md
  handoff --check <path>               check handoff sections
  status                               list tasks

Benchmark
  benchmark tasks                      list the fixed benchmark tasks
  benchmark report <results.json> [--out file]
`;

export async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  const cwd = process.cwd();
  const flags = { yes: rest.includes('--yes') };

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
    case 'adapter':
      return runAdapter(cwd, rest);
    case 'compile':
      return runCompile(cwd, rest);
    case 'context':
      return runContext(cwd, rest);
    case 'record':
      return runRecord(cwd, rest);
    case 'verify':
      return runVerify(cwd, rest);
    case 'handoff':
      return runHandoff(cwd, rest);
    case 'status':
      return runStatus(cwd);
    case 'benchmark':
      return runBenchmark(rest);
    default:
      console.error(`agent-optimizer: unknown command "${command}".\n`);
      console.log(HELP);
      return 1;
  }
}
