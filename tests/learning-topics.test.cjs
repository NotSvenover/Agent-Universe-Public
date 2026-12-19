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
