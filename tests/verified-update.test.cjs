const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  vm = require('node:vm');
const learning = require('../src/learning/learning.cjs'),
  memory = require('../src/memory/memory.cjs'),
  edit = require('../src/projects/self-edit.cjs');
const ui = fs.readFileSync(path.join(__dirname, '../ui/brain/memory.js'), 'utf8');
const signal = vm.runInNewContext(
  '(' + ui.slice(ui.indexOf('function chatSignal('), ui.indexOf('const roundViewer')) + ')',
);
const points = vm.runInNewContext(
  '(' + ui.slice(ui.indexOf('function memoryPoints('), ui.indexOf('function recentChanges(')) + ')',
);
const tick = () => new Promise((r) => setImmediate(r));
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'verified-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test('Broninventaris volgt lokale imports en bewaart de originelen van een gezamenlijke wijziging', (t) => {
  const src = require('../src/projects/project-files.cjs'),
    plan = require('../src/projects/self-plan.cjs');
  const inventory = plan.inventory(),
    names = edit
      .discoverDependencies([inventory.get('src/projects/self-edit.cjs')], inventory)
      .map((f) => f.name);
  assert.ok(inventory.size > 40);
  assert.ok(names.includes('src/projects/project-files.cjs'));
  const root = folder(t),
    dir = folder(t);
  const files = ['one.cjs', 'two.cjs'].map((name) => {
    fs.writeFileSync(path.join(root, name), 'module.exports=1');
    return { ...src.read(root, name), text: 'module.exports=2' };
  });
  const result = src.apply({ root, dir, id: 'pair', files });
  const backupRoot = path.join(dir, 'local-backups', 'pair');
  const backup = path.join(backupRoot, fs.readdirSync(backupRoot)[0]);
  for (const f of files) {
    assert.equal(src.read(root, f.name).text, f.text);
    assert.equal(fs.readFileSync(path.join(backup, f.name), 'utf8'), 'module.exports=1');
  }
  assert.equal(result.changed.length, 2);
});
test('Studio combineert camera, geluidsontwerp, interface en mobiele metingen', () => {
  const guide = require('../src/ai/studio-policy.cjs').developmentGuide(
    'Camera systems, sound design, user interfaces, mobile optimization',
  );
  assert.match(guide, /CurrentCamera/);
  assert.match(guide, /Sound.TimePosition/);
  assert.match(guide, /AbsoluteSize.X/);
  assert.match(guide, /TouchEnabled/);
});
test('Het brein onderscheidt lezende, schrijvende en beoordelende agents tijdens hun bijdrage', async () => {
  const council = {},
    history = [];
  const team = require('../src/ai/specialist-team.cjs').create(
    council,
    () => {
      history.push(...signal([{ id: 'j', state: 'Bezig', council }]).activity);
    },
    async () => 'advies',
    () => false,
    () => false,
  );
  await team.plan('Server', 'goal', '', '', ['a', 'b'], 0);
  await team.write('a', 'Implement', false, async () => 'done');
  await team.write('b', 'Independent code review.', false, async () => 'ok');
  assert.ok(history.some((s) => s.endsWith('Leest')));
  assert.ok(history.some((s) => s.includes('Backend') && s.endsWith('Schrijft')));
  assert.ok(history.some((s) => s.includes('Reviewer') && s.endsWith('Beoordeelt')));
  assert.equal(signal([{ id: 'j', state: 'Klaar', council }]).activity.length, 0);
});
test('Geblokkeerde installatie, terugdraaien en hervatten bewaren de oorspronkelijke eindtijd', async (t) => {
  const updates = require('../src/core/program-updates.cjs'),
    root = folder(t),
    sha = 'b'.repeat(40);
  fs.mkdirSync(path.join(root, 'src'));
  const file = path.join(root, 'src', 'index.cjs');
  fs.writeFileSync(file, 'original');
  fs.writeFileSync(path.join(root, 'VERSIES.md'), '## v1.0.0\n');
  const ctx = {
    root,
    appVersion: 'v1.0.0',
    generation: 'test',
    blocked: () => '',
    fetchUpdate: async (d, id) => {
      if (!id) return { pending: true, sha, version: 'v2.0.0' };
      fs.writeFileSync(file, 'broken');

      throw Error('interrupted');
    },
  };
  const state = await updates.check(ctx, 'check');
  ctx.blocked = () => 'busy';
  await assert.rejects(updates.install(ctx, state.target), /busy/);
  ctx.blocked = () => '';
  await assert.rejects(updates.install(ctx, state.target), /interrupted/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'original');
  assert.equal(fs.existsSync(path.join(root, 'src', 'new.js')), false);
  ctx.fetchUpdate = async (d, id) => {
    if (!id) return { pending: true, sha, version: 'v2.0.0' };
    fs.writeFileSync(file, 'candidate');
    fs.writeFileSync(path.join(root, 'src', 'new.js'), 'new');
  };
  await updates.install(ctx, (await updates.check(ctx, 'check')).target);
  assert.equal(fs.readFileSync(file, 'utf8'), 'candidate');
  ctx.undoInstall();
  assert.equal(fs.existsSync(path.join(root, 'src', 'new.js')), false);
  assert.equal(fs.readFileSync(file, 'utf8'), 'original');
  const dir = folder(t),
    restored = folder(t),
    read = async (s) =>
      s.title + ' supports fast background processing without blocking user interactions.';
  const old = learning.create(dir, { read });
  const first = old.action({ key: 'start', limit: 5, withoutCodex: true });
  await tick();
  fs.cpSync(dir, restored, { recursive: true });
  old.action({ key: 'stop' });
  await tick();
  const next = learning.create(restored, { read });
  try {
    next.resume();
    assert.ok(next.busy());
    assert.equal(next.state().end, first.end);
  } finally {
    next.action({ key: 'stop' });
    await tick();
  }
});
test('Een losse chat vervolgt een eigen wijziging en deelt openbare kennis met een andere toegestane chat', async (t) => {
  const task = 'Verbeter de updateknop van Universe';
  assert.equal(edit.resolve(task), task);
  assert.equal(edit.resolve('doe dat', [{ task, standalone: true }]), task);
  const dir = folder(t),
    jobs = ['a', 'b'].map((id) => ({
      id,
      empty: true,
      team: [],
      task: '',
      standalone: id === 'a',
    }));
  const row = {
    agent: 'Gegevensbeheer',
    path: 'LihFolk Vault V2/04 Data/Storage.md',
    part: '',
    title: 'DataStore Fundamentals',
    topic: 'Spelersgegevens opslaan',
    facts: [
      'DataStoreService bewaart voortgang over meerdere sessies.',
      'Zorg dat mislukte leesacties de bestaande spelgegevens nooit overschrijven.',
    ],
    tags: ['currency', 'inventory'],
  };
  fs.writeFileSync(
    path.join(dir, 'roblox-vault.json'),
    JSON.stringify({ version: 1, revision: 'a'.repeat(40), at: Date.now() - 400, entries: [row] }),
  );
  const bank = learning.create(dir, {
    read: async (s) =>
      'The ' +
      s.title +
      ' feature processes application components without blocking background requests.',
  });
  const store = memory.create(dir, bank),
    ask = (id, q) => store.action(jobs, { id, task: q, memory: { action: 'preview' } });
  const key = store.action(jobs, {
    id: 'a',
    task: 'Orion gebruikt het blauwe koraalprotocol voor synchronisatie.',
    memory: { action: 'add', type: 'Feit' },
  });
  const cross = () => ask('b', 'Orion koraalprotocol').some((row) => row.key === key);
  assert.equal(cross(), false);
  store.action(jobs, { id: 'a', key, memory: { action: 'shared', value: true } });
  assert.equal(cross(), true);
  const target = {
    id: 'new',
    rootId: 'b',
    task: 'Orion koraalprotocol',
    created: Date.now() + 1000,
  };
  assert.match(store.recall([...jobs, target], target, '', true), /koraalprotocol/);
  assert.ok(!store.recall(jobs, { ...target, rootId: undefined }, '', true));
  store.action(jobs, { id: 'a', key, memory: { action: 'shared', value: false } });
  assert.equal(cross(), false);
  bank.action({ key: 'start', limit: 1, auto: true, withoutCodex: true });
  try {
    await tick();
    assert.ok(ask('a', 'parallel rekenen').length);
    assert.match(ask('b', 'parallel rekenen')[0].text, /worker_threads/);
    assert.ok(
      ask('b', 'Hoe kan ik in Roblox geld opslaan?').some((r) => /DataStoreService/.test(r.text)),
    );
  } finally {
    bank.action({ key: 'stop' });
    await tick();
  }
});
test('Twee parallelle rondes verschijnen in één brein en blijven vindbaar na herstart', async (t) => {
  const dir = folder(t),
    jobs = [{ id: 'p', empty: true, team: [] }];
  let store;
  const bank = learning.create(dir, {
    plan: async (terms, catalog) => ({
      queue: [catalog[terms[0] === 'alpha' ? 0 : 1]],
      missing: [],
      failed: [],
    }),
    read: async (s) =>
      s.title +
      ' ' +
      (s.key === learning.catalog[0].key
        ? 'Worker threads support asynchronous processing of independent datasets. '
        : 'Memory allocation controls heap usage for cached database objects. '
      ).repeat(8),
    changed: () => store.changed(),
  });
  store = memory.create(dir, bank);
  const before = store.revision;
  try {
    for (const topics of ['alpha', 'beta'])
      bank.action({ key: 'enqueue', topics, limit: 2, withoutCodex: true });
    await tick();
    assert.equal(bank.state().rounds.length, 2);
    const rows = store.view(jobs).rows;
    assert.equal(points(rows).length, 2);
    assert.ok(store.revision > before);
    assert.ok(rows.every((r) => r.text.length > 300));
    assert.deepEqual(
      memory
        .create(dir, learning.create(dir))
        .view(jobs)
        .rows.map((r) => r.key)
        .sort(),
      rows.map((r) => r.key).sort(),
    );
  } finally {
    bank.action({ key: 'stop' });
    await tick();
  }
});
test('Een achtergrondronde laat chat en limietcontroles beschikbaar en toont alleen echte punten', async (t) => {
  const dir = folder(t),
    bank = learning.create(dir, {
      read: async (s) => 'The ' + s.title + ' module supports efficient background processing.',
    }),
    store = memory.create(dir, bank),
    jobs = [{ id: 'p', empty: true, team: [] }];
  const day = require('../src/usage/daily-budget.cjs'),
    now = Date.now();
  assert.ok(day.describe({ at: now, weekEnd: now + 5 * 86400000, spent: 30, high: 35 }).hold);
  const counters = require('../src/usage/telemetry.cjs')(dir, {}, () => false);
  const usage = counters.geminiUsage().find((x) => x.model.startsWith('Gemma 4 26B'));
  assert.ok(usage.maxTpm > 0);
  let calls = 0;
  const send = () =>
    require('../src/ai/google-models.cjs').generate({
      model: usage.model,
      input: 'abc'.repeat(usage.maxTpm * 2),
      images: [],
      counters,
      key: 'test',
      request: async () => {
        calls++;
        throw Error('unexpected request');
      },
    });
  await assert.rejects(send(), /429.*TPM/);
  assert.equal(calls, 0);
  bank.action({ key: 'start', limit: 2, auto: true, withoutCodex: true });
  try {
    await tick();
    assert.ok(bank.busy());
    const rows = store.view(jobs).rows;
    assert.equal(points([...rows, ...rows, { text: '' }]).length, rows.length);
    const j = { id: 'future', rootId: 'p', created: Date.now() + 1000, task: 'parallel rekenen' };
    assert.match(store.recall([...jobs, j], j, '', true), /worker_threads/);
  } finally {
    bank.action({ key: 'stop' });
    await tick();
  }
});

test('Projectbewerkingen zijn expliciet en respecteren geschiedenis en echte bestandstoegang', (t) => {
  const task = 'Verbeter de updateknop van Universe',
    turn = { standalone: false, rootId: 'p' };
  const previous = { ...turn, task, selfEdit: true, selfTask: task, state: 'Fout' };
  assert.equal(edit.resolveFor(turn, task), task);
  assert.equal(edit.resolveFor(turn, 'Verbeter de updateknop'), '');
  assert.equal(edit.resolveFor({ ...turn, studio: true }, task), '');
  for (const follow of [
    'do it',
    'apply this',
    'fix it',
    'continue',
    'pas dit toe',
    'doe dat',
    'fix dit',
  ]) {
    assert.equal(edit.resolveFor(turn, follow, [previous]), task);
    assert.equal(edit.resolveFor(turn, follow, [{ ...previous, rootId: 'q' }]), '');
    assert.equal(
      edit.resolveFor({ ...turn, standalone: true }, follow, [{ ...previous, standalone: true }]),
      task,
    );
  }
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, 'sample.cjs'), 'module.exports=1');
  assert.doesNotThrow(() => edit.writable(dir, 'sample.cjs'));
  assert.throws(() => edit.writable(dir, 'missing.cjs'));
  assert.throws(() => edit.validate([{ name: 'sample.cjs', hash: 'fake' }], { files: [] }));
});
test('Werkelijke evaluatie koppelt de oorzaak en regressie aan de gevraagde onderdelen', () => {
  const work = require('../src/ai/self-work.cjs');
  const result = work.evaluateWork(
    [
      { title: 'A', goal: 'read' },
      { title: 'B', goal: 'write' },
    ],
    [{ state: 'Getest' }, { state: 'Open', reason: 'invalid data' }],
    4,
  );
  assert.equal(result.requirements[1].requested, 'write');
  assert.equal(result.actual.pending, 1);
  assert.equal(result.mistakes[0].reason, 'invalid data');
  assert.ok(result.techniques.some((x) => x.includes('Regressietests')));
});

test('Voltooide projecttaken delen alleen toegestane correcties met een nieuwe chat en een ander project', (t) => {
  const dir = folder(t),
    old = { id: 'a', task: 'Bouw de Orion server', created: 10, team: [], empty: true };
  const work = {
    id: 'v',
    rootId: 'a',
    created: 20,
    task: 'Los het Orion wachtrijprobleem op',
    state: 'Klaar',
    team: [
      {
        stage: 0,
        name: 'Backend',
        state: 'Klaar',
        role: 'Bouw',
        result:
          'De Orion wachtrij gebruikt voortaan een transactie om dubbele reserveringen te voorkomen.',
        end: 30,
      },
    ],
  };
  const fresh = {
    id: 'b',
    created: 1000,
    task: 'Hoe werkt de Orion wachtrij?',
    standalone: true,
    team: [],
  };
  const project = { ...fresh, id: 'c', standalone: false };
  const list = [old, work, fresh, project],
    m = memory.create(dir);
  const [row] = m.view(list).rows;
  assert.ok(row);
  assert.equal(m.recall(list, fresh, '', true), '');
  assert.match(m.recall(list, { ...fresh, id: 'follow', rootId: 'a' }, '', true), /transactie/);
  m.action(list, { id: 'a', key: row.key, memory: { action: 'shared', value: true } });
  const reload = memory.create(dir);
  for (const target of [fresh, project, { ...fresh, rootId: 'b', id: 'next' }]) {
    const text = reload.recall(list, target, '', true);
    assert.match(text, /dubbele reserveringen/);
    assert.ok(!text.includes(work.task));
  }
  assert.equal(reload.recall(list, { ...fresh, id: 'unknown' }, '', true), '');
});

test('Een opdracht in een losse chat schrijft pas met toestemming en kan daarna verder', (t) => {
  const root = folder(t),
    dir = folder(t),
    task = 'Verbeter de updateknop van Universe';
  const resolved = edit.resolveFor({ standalone: true }, task);
  const file = path.join(root, 'button.cjs');
  fs.writeFileSync(file, 'module.exports=false');
  const before = require('../src/projects/project-files.cjs').read(root, 'button.cjs');
  const snapshot = { files: [before] },
    options = { root, dir, id: 'chat', files: [{ ...before, text: 'module.exports=true' }] };
  assert.equal(
    edit.resolveFor({ standalone: true }, 'doe dat', [{ standalone: true, task: resolved }]),
    task,
  );
  for (const access of ['read', 'ask'])
    assert.throws(() => edit.applyAuthorized(options, snapshot, access, false));
  assert.equal(fs.readFileSync(file, 'utf8'), 'module.exports=false');
  edit.applyAuthorized(options, snapshot, 'ask', true);
  assert.equal(fs.readFileSync(file, 'utf8'), 'module.exports=true');
  assert.throws(() => edit.applyAuthorized(options, snapshot, 'always', false), /gewijzigd/);
});
test('Een afgewezen bron bewaart geen les en een geverifieerde correctie overleeft herstart', async (t) => {
  const dir = folder(t),
    src = learning.catalog[0],
    texts = [
      'The initial implementation blocks the main thread while fetching the project state.',
      'The accepted implementation blocks the main thread while fetching the project state.',
      'The corrected implementation uses a worker thread while fetching the project state.',
    ];
  let now = Date.now();
  for (let i = 0; i < 3; i++) {
    const engine = learning.create(dir, {
      now: () => now,
      plan: async () => ({ queue: [src], total: 1, failed: [], missing: [] }),
      read: async () => texts[i],
      review: async () => [{ key: src.key, keep: i > 0 }],
    });
    engine.action({ key: 'start', limit: 1, topics: 'Roblox' });
    await tick();
    engine.action({ key: 'stop' });
    await tick();
    const after = learning.create(dir);
    assert.equal(after.rows().length, i ? 1 : 0);
    assert.equal(after.state().evaluation.reusableLessons.length, i ? 1 : 0);
    if (i === 2) assert.match(after.rows()[0].text, /worker thread/);
    now += 86401000;
  }
});

test('Een afgeronde wijziging activeert de bestaande updateknop en laadt dezelfde versie opnieuw', async (t) => {
  const updates = require('../src/core/program-updates.cjs'),
    root = folder(t);
  fs.writeFileSync(path.join(root, 'VERSIES.md'), '## v1.0.0');
  const file = path.join(root, 'universe.cjs');
  fs.writeFileSync(file, 'module.exports=1');
  const ctx = {
    root,
    appVersion: 'v1.0.0',
    generation: 'first',
    loaded: updates.signature(root),
    blocked: () => '',
    fetchUpdate: async () => ({ pending: false }),
  };
  const elements = {},
    listeners = [],
    jobs = [],
    button = { dataset: {}, setAttribute() {}, querySelector: () => ({}) };
  let loaded = 0;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/updates/update.js'), 'utf8'), {
    document: {
      querySelector: (s) => (s === '#atlasRail' ? { insertBefore() {}, querySelector() {} } : null),
      body: { classList: { contains: () => false } },
      createElement: () => button,
      getElementById: (id) => (elements[id] ??= {}),
    },
    window: { addEventListener: (event, fn) => listeners.push(fn) },
    routeSettings: ctx,
    jobs,
    url: 'local',
    sending: false,
    sendingRoots: new Set(),
    preparing: new Set(),
    pendingMedia: new Map(),
    clearTimeout() {},
    setTimeout(fn, ms) {
      if (ms === 500) fn();
      return 1;
    },
    AbortSignal,
    location: {
      reload() {
        loaded = require(file);
      },
    },
    fetch: async (url, params) => ({
      ok: true,
      json: async () => {
        if (url.endsWith('/state')) return { generation: 'second' };
        const { key, id } = JSON.parse(params.body);
        if (key !== 'apply') return updates.check(ctx, key);
        await updates.install(ctx, id);
        return { restarting: true, generation: 'first' };
      },
    }),
  });
  await tick();
  assert.equal(button.dataset.pending, 'false');
  fs.writeFileSync(file, 'module.exports=2');
  jobs.push({ id: 'job', selfEdit: true, state: 'Klaar', council: { changed: ['universe.cjs'] } });
  listeners.forEach((fn) => fn());
  await tick();
  assert.equal(button.dataset.pending, 'true');
  await elements.programApply.onclick();
  assert.equal(loaded, 2);
});

test('Uitleg geeft geen schrijfrecht en tegengestelde gegevensstromen blijven aparte feiten', () => {
  const task = 'Maak alleen uitleg over de updateknop';
  assert.equal(edit.resolve(task), '');
  assert.equal(edit.resolve('doe dat', [{ task, standalone: true }]), '');
  const facts = [{ key: 'one', text: 'Orion sends data to Vega.' }];
  require('../src/learning/duplicate.cjs').consolidate(facts, {
    key: 'two',
    text: 'Vega sends data to Orion.',
  });
  assert.equal(facts.length, 2);
});
