const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const focus = require('../src/learning/learning-topics.cjs'),
  { create, catalog } = require('../src/learning/learning.cjs');
const tick = () => new Promise((r) => setImmediate(r));
const signal = new AbortController().signal;
const fake = async (url) => {
  if (url.includes('Roblox/creator-docs'))
    return {
      tree: [
        { type: 'blob', path: 'content/en-us/tutorials/pathfinding.md' },
        { type: 'blob', path: '../../ignore.yaml' },
      ],
    };
  if (url.includes('developer.mozilla.org'))
    return [
      { title: 'CSS grid layout', url: '/en-US/docs/Web/CSS/Guides/Grid_layout' },
      { title: 'Grid', url: 'https://website.example' },
    ];
  if (url.includes('wikipedia.org'))
    return {
      pages: [
        { title: 'Fotografie', key: 'Fotografie' },
        { title: 'Fotoalbums', key: 'Boek' },
      ],
    };
  return { tree: [] };
};
test('An optional focus accepts plain topics, deduplicates and never forwards secrets or links', () => {
  assert.deepEqual(focus.parse(), []);
  assert.deepEqual(focus.parse('Roblox,  CSS Grid ; ROBLOX'), ['ROBLOX', 'CSS Grid']);
  for (const t of [
    'https://test',
    'api key hier',
    'persoon@test.example',
    'mijn wachtwoord',
    'a,b,c',
    'aa,bb,cc,dd,ee,ff,gg',
    '123456789',
    'x'.repeat(240),
    {},
  ])
    assert.throws(() => focus.parse(t));
  assert.ok(!focus.source('Websites', 'http://127.0.0.1/', 'Test'));
  assert.ok(
    !focus.source(
      'Roblox',
      'https://raw.githubusercontent.com/Roblox/creator-docs/main/content/en-us/../a.md',
      'Test',
    ),
  );
  assert.ok(!focus.source('Wikipedia', 'https://nl.wikipedia.org.example.org/wiki/ok', 'Test'));
  assert.ok(!focus.source('Wikipedia', 'javascript:alert(1)', 'Test'));
});
test('Each matching subject gets a first turn. Unsupported requests never trigger a random general round', async () => {
  const plan = await focus.plan(
    ['Roblox pathfinding', 'CSS grid', 'React Native knoppen', 'Fotografie', 'Roblox blabladienst'],
    catalog,
    signal,
    fake,
  );
  assert.deepEqual(
    plan.queue.slice(0, 4).map((s) => s.area),
    ['Roblox', 'Websites', 'Apps', 'Wikipedia'],
  );
  assert.deepEqual(plan.missing, ['Roblox blabladienst']);
  assert.ok(plan.queue.slice(0, 4).every((s) => !s.url.includes('example')));
  assert.equal(plan.queue.length, new Set(plan.queue.map((s) => s.key)).size);
  const empty = await focus.plan(['Roblox blabladienst'], catalog, signal, fake);
  assert.equal(empty.queue.length, 0);
});
test('General continuation alternates trusted sources, skips seen URLs and stays local during focused rounds', async () => {
  const found = await focus.expand(catalog, [], signal, fake);
  assert.deepEqual(found.failed, []);
  assert.deepEqual(
    found.queue.map((s) => s.area),
    ['Roblox', 'Websites'],
  );
  const next = await focus.expand(catalog, [found.queue[0].key], signal, fake);
  assert.equal(next.queue.length, 1);
  assert.equal(next.queue[0].area, 'Websites');
  assert.ok(next.queue.every((s) => focus.valid(s, s.key)));
});
test('General research continues with a new reference after exhausting the static list', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'extended-round-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const seen = Object.fromEntries(catalog.map((s) => [s.key, Date.now()]));
  fs.writeFileSync(
    path.join(dir, 'learning.json'),
    JSON.stringify({ turn: 0, facts: [], rules: [], seen }),
  );
  const engine = create(dir, {
    expand: (docs, blocked, abort) => focus.expand(docs, blocked, abort, fake),
    read: async (src) =>
      'This practical ' + src.title + ' guide describes a responsive site layout in detail.',
  });
  engine.action({ key: 'start', limit: 60, auto: true });
  try {
    await tick();
    assert.equal(engine.state().added, 2);
    assert.equal(engine.state().checked, 2);
    assert.equal(engine.state().running, true);
    assert.equal(create(dir).rows().length, 2);
  } finally {
    engine.action({ key: 'stop' });
    await tick();
  }
});
test('Dynamic source notes survive reload, do not become executable code and can be undone', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'topic-round-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const opts = {
    plan: (terms, list, signal) => focus.plan(terms, list, signal, fake),
    read: async (s) =>
      'This published reference for ' + s.title + ' teaches safe editing techniques.',
    find: async () => {
      throw Error('No unrelated sources');
    },
  };
  const e = create(dir, opts);
  e.action({ key: 'start', limit: 1, auto: true, design: true, topics: 'fotografie' });
  try {
    await tick();
    const rows = e.rows();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].model, 'Wikipedia');
    assert.equal(rows[0].link, 'https://nl.wikipedia.org/wiki/Fotografie');
    assert.ok(e.match('Wat weet je van fotografie?').includes(rows[0].key));
  } finally {
    e.action({ key: 'stop' });
    await tick();
  }
  const stored = JSON.parse(fs.readFileSync(path.join(dir, 'learning.json')));
  assert.ok(!stored.searchCode.includes('Fotografie'));
  assert.ok(!JSON.parse(fs.readFileSync(path.join(dir, 'learning-session.json'))).topics);
  const loaded = create(dir, opts);
  assert.equal(loaded.rows().length, 1);
  assert.equal(loaded.match('fotografie')[0], loaded.rows()[0].key);
  loaded.action({ key: 'undo' });
  assert.equal(loaded.rows().length, 0);
  assert.deepEqual(loaded.match('fotografie'), []);
});

const codeIndex = async (url) => {
  if (url.includes('Roblox/creator-docs'))
    return {
      tree: [
        ...Array.from({ length: 40 }, (_, n) => ({
          type: 'blob',
          path: 'content/en-us/luau/lesson-' + n + '.md',
        })),
        { type: 'blob', path: 'content/en-us/tutorials/fundamentals/coding-1/variables.md' },
        { type: 'blob', path: 'content/en-us/marketing/banners.md' },
      ],
    };
  if (url.includes('developer.mozilla.org'))
    return [
      { title: 'Grammar and types', url: '/en-US/docs/Web/JavaScript/Guide/Grammar_and_types' },
    ];
  throw Error('A coding request must stay in the technical indexes');
};
test('Dutch sentences find both Luau lessons and general programming without leaking the topic', async () => {
  const calls = [];
  const found = await focus.plan(
    ['Ik wil leren coderen voor Roblox games en programmeren in het algemeen'],
    catalog,
    signal,
    async (url) => {
      calls.push(url);
      return codeIndex(url);
    },
  );
  assert.deepEqual(found.failed, []);
  assert.deepEqual(found.missing, []);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((u) => !u.includes('q=')));
  assert.match(found.queue[0].url, /\/coding-1\/variables\.md$/);
  assert.match(found.queue[1].url, /javascript\/guide/);
  assert.ok(!found.queue.some((d) => /banners/.test(d.url)));
  assert.equal(found.queue.length, new Set(found.queue.map((d) => d.key)).size);
  assert.ok(found.queue.length > 40);
  assert.deepEqual(
    (await focus.plan(['Roblox code schrijven voor blabladienst'], catalog, signal, codeIndex))
      .queue,
    [],
  );
});
test('A focused no-Codex round can still start after seeing the first 24 relevant pages today', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'learning-coding-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const topics = 'leren coderen voor Roblox games';
  const plan = (terms, list, sig, _, recent) => focus.plan(terms, list, sig, codeIndex, recent);
  const seen = Object.fromEntries(
    [...(await plan([topics], catalog, signal)).queue.slice(0, 24), ...catalog].map((s) => [
      s.key,
      Date.now(),
    ]),
  );
  fs.writeFileSync(
    path.join(dir, 'learning.json'),
    JSON.stringify({ turn: 0, seen, facts: [], rules: [] }),
  );
  let calls = 0;
  const engine = create(dir, {
    plan,
    read: async (s) =>
      'A scripting lesson on ' + s.title + ' teaches developers to safely store local variables.',
    review: async (batch, _, stats) => {
      assert.equal(stats.withoutCodex, true);
      calls++;
      return [];
    },
  });
  engine.action({ key: 'start', limit: 30, auto: true, design: true, topics, withoutCodex: true });
  try {
    await tick();
    const status = engine.state();
    assert.equal(status.running, true);
    assert.ok(status.checked > 0);
    assert.ok(status.discovered >= 40);
    assert.ok(status.recent >= 24);
    assert.equal(calls, 1);
    assert.ok(engine.rows().every((s) => s.model === 'Roblox' && !seen[s.key]));
    assert.ok(engine.rows().length);
  } finally {
    engine.action({ key: 'stop' });
    await tick();
  }
});
test('Empty selections explain if a subject is unknown or has only recent sources', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'learning-empty-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const opts = {
    plan: (terms, list, sig, _, recent) => focus.plan(terms, list, sig, fake, recent),
    follow: async () => [],
  };
  const docs = await focus.plan(['Roblox pathfinding'], catalog, signal, fake);
  fs.writeFileSync(
    path.join(dir, 'learning.json'),
    JSON.stringify({
      turn: 0,
      facts: [],
      rules: [],
      seen: Object.fromEntries(docs.queue.map((s) => [s.key, Date.now()])),
    }),
  );
  const engine = create(dir, opts);
  for (const [topics, msg] of [
    ['Roblox pathfinding', /24 uur/],
    ['Roblox blabladienst', /trefwoorden/],
  ]) {
    engine.action({ key: 'start', limit: 1, topics, withoutCodex: true });
    await tick();
    assert.equal(engine.state().running, true);
    assert.equal(engine.state().checked, 0);
    assert.ok(engine.state().events.some((e) => msg.test(e)));
    engine.action({ key: 'stop' });
    await tick();
  }
});

test('Vervolg zoekt documentatie en slaat bekende adressen over', async () => {
  const get = async (url) =>
    url.includes('playwright')
      ? {
          tree: [
            { type: 'blob', path: 'docs/src/debugging.md' },
            { type: 'blob', path: 'docs/src/debug.md' },
          ],
        }
      : {};
  const found = await focus.follow(['Autonomous debugging'], [], signal, new Set(), 0, get);
  assert.equal(found.length, 2);
  assert.ok(found.every((p) => focus.valid(p, p.key)));
  assert.equal(
    (await focus.follow(['Autonomous debugging'], [], signal, new Set([found[0].key]), 0, get))
      .length,
    1,
  );
});
test('Een lege selectie gaat zonder Codex door naar nieuwe bronnen en kan stoppen', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'follow-topic-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const e = create(dir, {
    plan: async () => ({ queue: [], failed: [], missing: ['debugging'] }),
    follow: async () => [catalog[0]],
    read: async () => 'Debugging breaks down failures into reproducible cases.',
  });
  try {
    e.action({ key: 'start', limit: 90, topics: 'debugging', withoutCodex: true });
    await tick();
    assert.equal(e.state().added, 1);
    assert.equal(e.state().withoutCodex, true);
    assert.equal(e.state().running, true);
  } finally {
    e.action({ key: 'stop' });
    await tick();
  }
});

test('Uitbreidingen van softwareonderwerpen sturen geen losse dubbelzinnige termen naar Wikipedia', async () => {
  const calls = [];
  const get = async (url) => {
    calls.push(url);
    return {
      tree: [],
      pages: [
        { title: 'Blade Runner', key: 'Blade_Runner' },
        { title: 'Miss Universe runners-up', key: 'Miss_Universe' },
      ],
    };
  };
  for (const turn of [1, 2, 3, 4, 5, 10, 20])
    assert.deepEqual(
      await focus.follow(['AI agent orchestration'], [], signal, new Set(), turn, get),
      [],
    );
  assert.ok(!calls.some((u) => u.includes('wikipedia.org')));
  for (const [term, title] of [
    ['AI agent orchestration', 'Blade Runner'],
    ['context management', 'Management information system'],
    ['automated testing', 'Genetic testing'],
    ['self-correcting AI agents', 'LEGO Agents'],
  ])
    assert.equal(focus.suitable(term, { area: 'Wikipedia', title, term: title }), false);
  assert.ok(
    focus.suitable('Regression testing', { area: 'Wikipedia', title: 'Regression testing' }),
  );
  assert.ok(focus.suitable('Fotografie', { area: 'Wikipedia', title: 'Digitale fotografie' }));
});
