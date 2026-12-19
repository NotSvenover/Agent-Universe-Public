const APP_ROOT = require('../src/core/root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const page = fs.readFileSync(path.join(APP_ROOT, 'ui/brain/scene.js'), 'utf8');
function scene() {
  const input = page.slice(
    page.indexOf(' function agentPosition('),
    page.indexOf(' let paletteKey'),
  );
  const context = vm.createContext({
    current: 'brain',
    time: 0,
    growth: null,
    limit: 10,
    originX: 0,
    originY: 0,
    paths: new Map(),
    opt: { motion: true },
    hover: null,
    focusItem: null,
    clamp: (v, a, b) => Math.max(a, Math.min(v, b)),
    from: [-5, 0, 1, -2, 2, 2, -4, -1, -1, 5, 0, -1, 2, -2, -2, 4, 1, 1],
    to: [0, 1, -5, 2, 2, -2, -1, -1, -4, 0, -1, 5, -2, -2, 2, 1, 1, 4],
    t: 0,
  });
  const locate = vm.runInContext(
    'const {min,max}=Math;function project(i,...d){return d.map((v,k)=>(1-t)*from[3*i+k]+t*to[3*i+k]+v)}' +
      input +
      ';agentPosition',
    context,
  );
  return { context, locate };
}
const group = (ids) => ({
  id: 'Tester',
  territory: ids.join(','),
  memories: ids.map((pos, i) => ({ i, pos, dx: 0, dy: 0, dz: 0 })),
});
test('Flights stay inside the correct colour across depth, morphs and reassignment', () => {
  const { context: c, locate } = scene();
  for (const n of [3, 2, 1]) {
    const g = group([0, 1, 2].slice(0, n)),
      other = group([3, 4, 5].slice(0, n));
    for (const owner of [g, other]) {
      const seen = new Set();
      for (let i = 0; i < 1200; i++) {
        c.time += 0.1;
        c.t = (i % 101) / 100;
        const [x, y, z] = locate(owner);
        const v = (owner === g ? -1 : 1) * ((1 - c.t) * x + c.t * z);
        assert.ok(v > 0 && Number.isFinite(y));
        if (i % 101 === 0) seen.add(x);
      }
      if (n === 3) assert.ok(seen.size > 2);
    }
  }
});
test('Growth scrubbing respects visible memories and zero-memory roles have no territory', () => {
  const { context: c, locate } = scene(),
    g = group([0, 1, 2]);
  c.growth = { paused: true };
  c.limit = 0;
  locate(g);
  assert.equal(g.placed, false);
  c.limit = 1;
  assert.deepEqual([...locate(g)], [-5, 0, 1]);
  c.limit = 3;
  locate(g);
  c.limit = 2;
  for (let i = 0; i < 10; i++) {
    c.time += 1;
    const xyz = locate(g);
    assert.ok(xyz[2] >= 1 && xyz[2] <= 2);
  }
  const empty = group([]);
  locate(empty);
  assert.ok(!empty.placed);
});
