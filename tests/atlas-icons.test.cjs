const test = require('node:test');
const assert = require('node:assert/strict');
const page = require('node:fs').readFileSync(
  require('node:path').join(__dirname, '../ui/brain/scene.js'),
  'utf8',
);
test('Activiteit, geselecteerde rollen en overdrachten krijgen voorrang ongeacht aantal herinneringen', () => {
  const score = require('node:vm').runInNewContext(
    page.slice(page.indexOf('function iconPriority'), page.indexOf('function renderItems')) +
      ';iconPriority',
  );
  const now = 1700000000000;
  const rank = (id, fields = {}) =>
    score({ id, count: 1, ...fields }, 'focus', new Set(['sender']), now);
  const recent = rank('Tester', { work: [{ at: now - 5000 }] });
  assert.ok(recent > rank('Archive', { count: 20000, work: [{ at: now - 4000000 }] }));
  assert.ok(rank('Manager') > recent);
  assert.ok(rank('sender') > rank('Manager'));
  assert.ok(rank('active', { busy: true, count: 0 }) > rank('sender'));
  assert.ok(rank('focus') > rank('active', { busy: true }));
});

test('Alle sectoren houden een icoon, ook vlak bij een actieve agent en boven de naamlimiet', () => {
  const layer = require('node:vm').runInNewContext(
    page.slice(page.indexOf('function agentLayer'), page.indexOf('function renderItems')) +
      ';agentLayer',
  );
  const agents = Array.from({ length: 36 }, (_, i) => ({
    id: String(i),
    placed: true,
    x: i * 30,
    y: 0,
    busy: i === 0,
  }));
  const sender = { id: 'sender' },
    idle = { id: 'idle' };
  const senders = new Set([sender.id]);
  for (const capacity of [3, 10]) {
    const { visible, named } = layer(
      [...agents, sender, idle],
      (g) => g.placed || senders.has(g.id),
      (g) => Number(g.busy),
      capacity,
      '34',
      agents[35],
      senders,
    );
    assert.equal(visible.length, 37);
    assert.ok(visible.includes(agents[1]));
    assert.ok(!visible.includes(idle));
    for (const g of [agents[0], agents[34], agents[35], sender]) assert.ok(named.has(g));
    assert.ok(named.size <= Math.max(4, capacity));
  }
});

test('Names adapt to projection, movement and recent work without hiding icons', () => {
  const layer = require('node:vm').runInNewContext(
    page.slice(page.indexOf('function agentLayer'), page.indexOf('function renderItems')) +
      ';agentLayer',
  );
  const a = { id: 'Python Developer', x: 200, y: 80 },
    b = { id: 'B', x: 230, y: 85 },
    c = { id: 'C', x: 700, y: 90 };
  const view = { left: 0, right: 500, height: 300, now: 100 };
  const run = (limit = 4) =>
    layer(
      [a, b, c],
      () => true,
      (g) => (g === a ? 55 : 20),
      limit,
      null,
      null,
      new Set(),
      view,
    );
  assert.equal(run().named.size, 1);
  b.x = 350;
  assert.equal(run().named.size, 2);
  b.busy = true;
  assert.ok(run(1).named.has(b));
  b.busy = false;
  view.now += 2000;
  assert.ok(run(1).named.has(b));
  view.now += 31000;
  assert.ok(run(1).named.has(a));
  view.right = 800;
  assert.equal(run().named.size, 3);
});

test('An idle role behind the toolbar does not consume the last name slot', () => {
  const layer = require('node:vm').runInNewContext(
    page.slice(page.indexOf('function agentLayer'), page.indexOf('function renderItems')) +
      ';agentLayer',
  );
  const top = { id: 'Manager', x: 200, y: 40 },
    middle = { id: 'Lua Developer', x: 170, y: 130 };
  const result = layer(
    [top, middle],
    () => true,
    (g) => (g === top ? 800 : 10),
    1,
    null,
    null,
    new Set(),
    { now: 100, top: 60, bottom: 200, left: 10, right: 450 },
  );
  assert.ok(result.named.has(middle));
  assert.equal(result.visible.length, 2);
});

test('More than 360 specialists keep distinct, stable colors', () => {
  const source = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '../ui/brain/memory.js'),
    'utf8',
  );
  const palette = require('node:vm').runInNewContext(
    source.slice(
      source.indexOf('const colours ='),
      source.indexOf('const fmt =', source.indexOf('const colours =')),
    ) + ';palette',
  );
  const names = Array.from({ length: 1400 }, (_, i) => 'Agent ' + i + ' Developer');
  const colors = names.map((n) => palette(n)[0]);
  assert.equal(new Set(colors).size, names.length);
  for (const [i, n] of names.entries()) {
    assert.match(colors[i], /^#[a-f0-9]{6}$/);
    assert.equal(palette(n)[0], colors[i]);
  }
});
