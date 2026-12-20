const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { lead, create } = require('../src/ai/specialist-team.cjs');
test('Specialisten werken parallel en geven alleen ontvangen advies door', async () => {
  const c = {};
  let peak = 0;
  const team = create(
    c,
    () => {},
    async (m) => {
      peak = Math.max(peak, c.workers.filter((w) => w.state === 'Bezig').length);
      await new Promise((r) => setImmediate(r));
      if (m === 'b') throw Error('quota');
      return 'advies ' + m;
    },
    (m) => m.startsWith('local'),
    (m) => m === 'codex',
  );
  assert.ok(
    await team.plan(
      'memory',
      'goal',
      'reason',
      'source',
      ['a', 'a', 'b', 'local1', 'local2', 'codex'],
      0,
    ),
  );
  assert.equal(peak, 3);
  await team.write('codex', 'Implement\ncode', false, async (m, p) => {
    assert.match(p, /^Implement\n/);
    assert.match(p, /advies a/);
    assert.match(p, /advies local1/);
    assert.deepEqual(c.workers.at(-1).sources, ['a', 'local1']);
    return 'ok';
  });
  assert.equal(c.workers.at(-1).name, 'Gegevensbeheer');
  assert.equal(new Set(c.workers.map((w) => w.name)).size, 4);
  assert.ok(c.workers.every((w) => w.state !== 'Bezig'));
  assert.equal(await team.plan('frontend', 'x', '', '', ['codex'], 1), false);
  assert.equal(c.workers.length, 0);
});
test('Herbruik vakrollen bij hoofdstukken', () => {
  assert.deepEqual(
    [
      'roblox',
      'website',
      'model',
      'performance',
      'security',
      'knowledge',
      'strategy',
      'verification',
      'research',
    ].map(lead),
    [
      'Roblox',
      'Frontend',
      'AI-ontwikkeling',
      'Optimalisatie',
      'Beveiliging',
      'Gegevensbeheer',
      'Architect',
      'Tester',
      'Backend',
    ],
  );
});
