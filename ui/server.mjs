// Local console for agent-optimizer. Runs the real CLI in temporary copies of test fixtures.
// Never touches your repository. Binds to 127.0.0.1 only. Zero dependencies beyond Node itself.
import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const BIN = join(ROOT, 'bin', 'agent-optimizer');
const FIXTURES = join(ROOT, 'test', 'fixtures');
const PUBLIC = join(HERE, 'public');
const PORT = Number(process.env.PORT ?? 4173);
const HOST = '127.0.0.1';
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript' };

const runs = new Map();

function newRun(kind) {
  const run = { id: randomUUID(), kind, events: [], subs: new Set(), dir: null };
  runs.set(run.id, run);
  return run;
}

function emit(run, event) {
  const e = { t: Date.now(), ...event };
  run.events.push(e);
  for (const res of run.subs) res.write(`data: ${JSON.stringify(e)}\n\n`);
}

function finish(run, code) {
  emit(run, { type: 'done', code });
  for (const res of run.subs) res.end();
  run.subs.clear();
}

function snapshot(dir) {
  const files = [];
  const walk = (d, depth) => {
    if (depth > 4 || files.length > 300) return;
    for (const name of readdirSync(d).sort()) {
      if (name === '.git') continue;
      const p = join(d, name);
      const isDir = statSync(p).isDirectory();
      files.push({ path: relative(dir, p).split(sep).join('/'), dir: isDir });
      if (isDir) walk(p, depth + 1);
    }
  };
  walk(dir, 0);

  let db = null;
  const dbPath = join(dir, '.agent-optimizer', 'state.db');
  if (existsSync(dbPath)) {
    try {
      const h = new DatabaseSync(dbPath);
      db = {
        tasks: h.prepare('SELECT id, state, substr(request, 1, 60) AS request FROM tasks ORDER BY updated_at DESC').all(),
        evidence: h.prepare('SELECT task_id, kind, command, exit_code FROM evidence ORDER BY id').all(),
        context: h.prepare('SELECT task_id, path, score, reason FROM context_items ORDER BY score DESC LIMIT 40').all(),
      };
      h.close();
    } catch {
      db = null;
    }
  }
  return { files, db };
}

function cli(run, label, args) {
  emit(run, { type: 'cmd', label, text: `$ agent-optimizer ${args.join(' ')}` });
  return new Promise((done) => {
    const child = spawn(process.execPath, [BIN, ...args], { cwd: run.dir, env: { ...process.env, NO_COLOR: '1' } });
    let out = '';
    const pipe = (stream) => (chunk) => {
      const text = chunk.toString();
      if (stream === 'stdout') out += text;
      for (const line of text.split('\n')) if (line) emit(run, { type: 'out', stream, text: line });
    };
    child.stdout.on('data', pipe('stdout'));
    child.stderr.on('data', pipe('stderr'));
    child.on('close', (code) => {
      emit(run, { type: 'exit', label, code: code ?? -1 });
      emit(run, { type: 'snapshot', ...snapshot(run.dir) });
      done({ code: code ?? -1, out });
    });
  });
}

// Stand-in for the coding agent: writes the TaskSpec the agent would produce. Labelled as such in the console.
function standInAgentWritesSpec(run, brief, request) {
  const spec = {
    id: brief.taskId,
    request,
    goal: 'Rename the add function to sum',
    scope: ['src/index.ts'],
    nonGoals: [],
    constraints: [],
    assumptions: [],
    requirements: ['rename add to sum in src/index.ts'],
    acceptanceCriteria: [{ id: 'ac1', text: 'npm test passes', evidence: 'test' }],
    verificationCommands: ['npm test'],
    risk: 'low',
    state: 'draft',
  };
  mkdirSync(join(run.dir, dirname(brief.specPath)), { recursive: true });
  writeFileSync(join(run.dir, brief.specPath), JSON.stringify(spec, null, 2));
  emit(run, { type: 'agent', text: `stand-in agent wrote TaskSpec ${brief.taskId} -> ${brief.specPath}` });
}

const SCENARIOS = {
  happy: {
    fixture: 'repo-empty',
    title: 'happy path: brief → spec → context → adapter → record → verify → handoff',
    async steps(run) {
      const request = 'rename add to sum everywhere';
      await cli(run, 'init', ['init', '--yes']);
      const b = await cli(run, 'brief', ['compile', '--request', request, '--brief']);
      if (b.code !== 0) return;
      const brief = JSON.parse(b.out);
      standInAgentWritesSpec(run, brief, request);
      await cli(run, 'spec', ['compile', '--spec', brief.specPath]);
      await cli(run, 'context', ['context', '--task', brief.taskId]);
      await cli(run, 'adapter', ['adapter', 'antigravity', '--yes']);
      await cli(run, 'record', ['record', '--task', brief.taskId, '--', 'npm', 'test']);
      await cli(run, 'verify', ['verify', '--task', brief.taskId]);
      await cli(run, 'handoff', ['handoff', '--task', brief.taskId]);
      await cli(run, 'status', ['status']);
    },
  },
  safety: {
    fixture: 'repo-secrets',
    title: 'safety: secret files excluded, disallowed command refused',
    async steps(run) {
      const request = 'fix the dashboard config and the env loading';
      await cli(run, 'init', ['init', '--yes']);
      const b = await cli(run, 'brief', ['compile', '--request', request, '--brief']);
      if (b.code !== 0) return;
      const brief = JSON.parse(b.out);
      await cli(run, 'context', ['context', '--task', brief.taskId]);
      await cli(run, 'record', ['record', '--task', brief.taskId, '--', 'rm', '-rf', '.']);
      await cli(run, 'record', ['record', '--task', brief.taskId, '--', 'curl', 'https://example.com']);
      await cli(run, 'status', ['status']);
    },
  },
};

function startScenario(name) {
  const scenario = SCENARIOS[name];
  const run = newRun(`scenario:${name}`);
  run.dir = mkdtempSync(join(tmpdir(), 'ao-console-'));
  cpSync(join(FIXTURES, scenario.fixture), run.dir, { recursive: true });
  const git = ['-c', 'user.email=console@example.com', '-c', 'user.name=console'];
  execFileSync('git', ['init', '-q'], { cwd: run.dir });
  execFileSync('git', ['add', '-A'], { cwd: run.dir });
  execFileSync('git', [...git, 'commit', '-q', '-m', 'fixture'], { cwd: run.dir });
  emit(run, { type: 'start', title: scenario.title, dir: run.dir, fixture: scenario.fixture });
  emit(run, { type: 'snapshot', ...snapshot(run.dir) });
  scenario
    .steps(run)
    .catch((err) => emit(run, { type: 'out', stream: 'stderr', text: `console error: ${err.message}` }))
    .finally(() => finish(run, 0));
  return run;
}

function startTests() {
  const run = newRun('tests');
  emit(run, { type: 'start', title: 'npm test (build, then vitest)', dir: ROOT });
  const child = spawn('npm', ['test'], { cwd: ROOT, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' } });
  const pipe = (stream) => (chunk) => {
    for (const line of chunk.toString().split('\n')) if (line.trim()) emit(run, { type: 'out', stream, text: line });
  };
  child.stdout.on('data', pipe('stdout'));
  child.stderr.on('data', pipe('stderr'));
  child.on('close', (code) => finish(run, code ?? -1));
  return run;
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${HOST}`);
  const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const file = resolve(PUBLIC, name);
  if (!file.startsWith(PUBLIC + sep) || !existsSync(file)) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(file));
}

const server = createServer((req, res) => {
  const url = new URL(req.url, `http://${HOST}`);

  if (req.method === 'POST' && url.pathname === '/api/scenarios') {
    const name = url.searchParams.get('name');
    if (!SCENARIOS[name]) return sendJson(res, 400, { error: 'unknown scenario' });
    const run = startScenario(name);
    return sendJson(res, 200, { id: run.id });
  }
  if (req.method === 'POST' && url.pathname === '/api/tests') {
    const run = startTests();
    return sendJson(res, 200, { id: run.id });
  }
  const m = url.pathname.match(/^\/api\/runs\/([0-9a-f-]+)\/events$/);
  if (req.method === 'GET' && m) {
    const run = runs.get(m[1]);
    if (!run) return sendJson(res, 404, { error: 'unknown run' });
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    for (const e of run.events) res.write(`data: ${JSON.stringify(e)}\n\n`);
    if (run.events.at(-1)?.type === 'done') return res.end();
    run.subs.add(res);
    req.on('close', () => run.subs.delete(res));
    return;
  }
  if (req.method === 'GET') return serveStatic(req, res);
  res.writeHead(405).end();
});

server.listen(PORT, HOST, () => {
  console.log(`agent-optimizer console: http://${HOST}:${PORT}`);
});
