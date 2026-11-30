// Console client. Subscribes to one run at a time over server-sent events.
const $ = (id) => document.getElementById(id);
const log = $('log');
let source = null;
let steps = [];
let testLines = [];

function setConn(text) { $('conn').textContent = text; }

function line(cls, text) {
  const el = document.createElement('div');
  if (cls) el.className = cls;
  el.textContent = text;
  log.appendChild(el);
  log.scrollTop = log.scrollHeight;
}

function renderSteps() {
  const ol = $('steps');
  if (steps.length === 0) { ol.innerHTML = '<li class="dim">no run yet</li>'; return; }
  ol.innerHTML = '';
  for (const s of steps) {
    const li = document.createElement('li');
    li.className = 's-' + s.state;
    const mark = s.state === 'run' ? '[~~]' : s.state === 'ok' ? '[ok]' : s.state === 'fail' ? '[!!]' : '[  ]';
    const m = document.createElement('span');
    m.className = 'mark';
    m.textContent = mark;
    li.appendChild(m);
    li.appendChild(document.createTextNode(s.label));
    ol.appendChild(li);
  }
}

function renderTree(files) {
  $('tree').textContent = files.map((f) => (f.dir ? f.path + '/' : f.path)).join('\n') || '(empty)';
}

function cell(text, cls) {
  const td = document.createElement('td');
  if (cls) td.className = cls;
  td.textContent = text == null ? '' : String(text);
  return td;
}

function table(headers, rows) {
  const t = document.createElement('table');
  const tr = document.createElement('tr');
  for (const h of headers) { const th = document.createElement('th'); th.textContent = h; tr.appendChild(th); }
  t.appendChild(tr);
  for (const r of rows) {
    const row = document.createElement('tr');
    for (const c of r) row.appendChild(cell(c.v, c.cls));
    t.appendChild(row);
  }
  return t;
}

function renderDb(db) {
  const box = $('db');
  box.innerHTML = '';
  if (!db) { box.textContent = 'no state yet (run init)'; return; }
  box.appendChild(Object.assign(document.createElement('div'), { textContent: `tasks (${db.tasks.length})` }));
  box.appendChild(table(['id', 'state', 'request'],
    db.tasks.map((t) => [{ v: t.id }, { v: t.state, cls: t.state === 'completed' ? '' : 'dim' }, { v: t.request }])));
  box.appendChild(Object.assign(document.createElement('div'), { textContent: `evidence (${db.evidence.length})` }));
  box.appendChild(table(['kind', 'exit', 'command'],
    db.evidence.map((e) => [{ v: e.kind }, { v: e.exit_code, cls: e.exit_code === 0 ? 'num' : 'num' }, { v: e.command }])));
  box.appendChild(Object.assign(document.createElement('div'), { textContent: `context items (${db.context.length})` }));
  box.appendChild(table(['score', 'path', 'reason'],
    db.context.map((c) => [{ v: c.score, cls: 'num' }, { v: c.path }, { v: c.reason, cls: 'dim' }])));
}

function handle(e, kind) {
  switch (e.type) {
    case 'start':
      $('scenario-title').textContent = e.title;
      $('repo').textContent = e.dir ? 'sandbox: ' + e.dir : '';
      line('sys', `== ${e.title}`);
      if (kind === 'tests') { $('tests-out').textContent = ''; testLines = []; }
      break;
    case 'cmd':
      steps.push({ label: e.label, state: 'run' });
      renderSteps();
      line('cmd', e.text);
      break;
    case 'out':
      line(e.stream === 'stderr' ? 'stderr' : '', e.text);
      if (kind === 'tests') testLines.push(e.text);
      break;
    case 'agent':
      line('agent', '[stand-in agent] ' + e.text);
      break;
    case 'exit': {
      const s = steps.findLast((x) => x.label === e.label);
      if (s) s.state = e.code === 0 ? 'ok' : 'fail';
      renderSteps();
      line('exit' + (e.code === 0 ? '' : ' bad'), `exit ${e.code}`);
      break;
    }
    case 'snapshot':
      renderTree(e.files);
      renderDb(e.db);
      break;
    case 'done':
      line(e.code === 0 ? 'sys' : 'exit bad', `== finished (exit ${e.code})`);
      setConn('idle');
      setButtons(false);
      if (kind === 'tests') renderTests(e.code);
      if (source) source.close();
      break;
  }
}

function renderTests(code) {
  const out = $('tests-out');
  const keep = testLines.filter((l) => /✓|×|❯|FAIL|PASS|Test Files|Tests |Error|expected/.test(l));
  out.innerHTML = '';
  for (const l of keep.slice(-200)) {
    const d = document.createElement('div');
    d.className = /×|FAIL|Error|expected/.test(l) ? 'fail' : /✓|PASS/.test(l) ? 'pass' : 'warn';
    d.textContent = l;
    out.appendChild(d);
  }
  const summary = testLines.find((l) => /Tests\s+\d+ passed/.test(l)) ?? testLines.find((l) => /Tests\s+/.test(l));
  $('tests-summary').textContent = (code === 0 ? 'PASS  ' : 'FAIL  ') + (summary ? summary.trim() : `exit ${code}`);
  $('tests-summary').className = code === 0 ? '' : 'fail';
}

function setButtons(busy) {
  document.querySelectorAll('button').forEach((b) => { if (b.id !== 'clear-btn') b.disabled = busy; });
}

async function start(path, kind) {
  if (source) source.close();
  setButtons(true);
  steps = [];
  renderSteps();
  setConn('running');
  const res = await fetch(path, { method: 'POST' });
  const { id } = await res.json();
  source = new EventSource(`/api/runs/${id}/events`);
  source.onmessage = (m) => handle(JSON.parse(m.data), kind);
  source.onerror = () => { setConn('disconnected'); setButtons(false); };
}

document.querySelectorAll('button[data-scenario]').forEach((b) => {
  b.addEventListener('click', () => start('/api/scenarios?name=' + b.dataset.scenario, 'scenario'));
});
$('tests-btn').addEventListener('click', () => start('/api/tests', 'tests'));
$('clear-btn').addEventListener('click', () => { log.innerHTML = ''; steps = []; renderSteps(); });
