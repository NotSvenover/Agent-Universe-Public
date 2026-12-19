const APP_ROOT = require('../src/core/root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
test('Hersenen verdelen echte herinneringen over beide kanten', () => {
  const read = (name) => fs.readFileSync(path.join(APP_ROOT, name), 'utf8');
  const s = read('ui/brain/scene.js');
  const raw = atob(read('ui/brain/cortex.b64'));
  const geometry =
    s.slice(s.indexOf(' let seed'), s.indexOf(' const reduced')) +
    s.slice(s.search(/ const count\s*=\s*raw/), s.indexOf(' function forms')) +
    s.slice(s.indexOf(' const slots'), s.indexOf(' function populate'));
  const { points, core, territories } = vm.runInNewContext(
    'const tau=Math.PI*2,{sin,cos,min,max,sqrt,abs,pow}=Math;' +
      geometry +
      ';({points:brainSlots(),core,territories})',
    { raw },
  );
  const rows = Array.from({ length: 242 }, (_, i) => ({
    key: String(i),
    agent: i % 3 ? 'B' : 'A',
  }));
  const map = territories(rows),
    reverse = territories(rows.slice().reverse());
  assert.equal(new Set(map.values()).size, 242);
  for (const row of rows) assert.equal(map.get(row.key), reverse.get(row.key));
  const prior = new Map([...map].map(([key, pos]) => [key, { pos }]));
  const extra = { key: '00-new', agent: 'B' };
  const grown = territories([extra, ...rows], prior);
  assert.equal(new Set(grown.values()).size, 243);
  assert.ok(rows.filter((r) => grown.get(r.key) === map.get(r.key)).length >= 240);
  const xs = (name) => rows.filter((r) => r.agent === name).map((r) => core[map.get(r.key) * 3]);
  assert.ok(Math.max(...xs('A')) <= Math.min(...xs('B')));
  // A skewed population must not collapse every colour into long depth columns.
  const counts = [100, 71, 12, 9, 8, 7, 6, 5, 5, 4, 4, 4, 4, 3];
  const actual = counts.flatMap((n, i) =>
    Array.from({ length: n }, (_, k) => ({ agent: 'a' + i, key: i + '-' + k })),
  );
  const grouped = territories(actual);
  assert.equal(new Set(grouped.values()).size, actual.length);
  const compact = counts.filter((n, i) => {
    const zs = actual
      .filter((r) => r.agent === 'a' + i)
      .map((r) => core[3 * grouped.get(r.key) + 2]);
    return Math.max(...zs) - Math.min(...zs) < 1.1;
  });
  assert.ok(compact.length >= counts.length / 2);
  for (const size of [50, 242, 500]) {
    const slots = points.slice(0, size);
    assert.equal(new Set(slots).size, size);
    for (const axis of [0, 1, 2]) {
      const values = slots.map((i) => core[i * 3 + axis]);
      assert.ok(Math.max(...values) - Math.min(...values) > 1.45);
    }
    const left = slots.filter((i) => core[i * 3 + 2] < 0).length;
    assert.ok(Math.abs(left - size / 2) <= 2);
  }
});
