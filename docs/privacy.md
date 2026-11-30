# Privacy

Agent Optimizer is local-first. It does not send your code, prompts or results anywhere.

## What it reads
- Your git file list (`git ls-files`, respecting `.gitignore`) and the content of files it considers relevant to a task.
- `package.json` scripts and the `.agent-optimizer/` folder.

## What it never reads
- `.env*`, `*.pem`, `*.key`, `id_*` keys, `credentials*`, `secrets*`, `*.p12`, `*.pfx`.
- Any file over 200 KB, binary files, lockfiles, `node_modules/`, `dist/`, `build/`.
- Any file whose content matches a secret pattern (AWS key, GitHub token, OpenAI-style key, private key header, `password=`/`api_key=` assignments). These are listed as `excluded:secret` with no content.

Command output stored as evidence and handoffs go through the same redaction before they are written.

## What it writes
Only inside `.agent-optimizer/` and to the files you approve during `init` and `adapter` installs. Every change is shown first, and overwritten files are backed up under `.agent-optimizer/backups/`. `uninstall` removes what it created.

## Network
The CLI makes no network calls. The codebase contains no HTTP client, and a test checks for that. Telemetry is off, and `remoteCompilation` is `never` in `config.json`.

## Gitignore
`init` proposes ignoring `state.db`, `sessions/`, `logs/`, `backups/`, `tmp/` and `manifest.json`. You approve that line. `project-profile.md` and `decisions.md` are safe to share if your team wants them.

## Reset
`agent-optimizer uninstall` removes everything the tool created. Deleting `.agent-optimizer/` by hand also works, but it leaves your adapter files and managed blocks in place.
