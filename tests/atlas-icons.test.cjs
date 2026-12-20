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
