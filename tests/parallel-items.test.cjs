const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const lanes = require('../src/ai/parallel-items.cjs');
const signal = new AbortController().signal;
test('Separate item is stale after a conflicting edit, completion or wrong file', () => {
  const files = new Map([
      ['a', {}],
      ['b', {}],
    ]),
    f = { items: ['a', 'b', 'c'], next: 0, group: 1, prior: { 2: true } };
  const lane = lanes.pick(f, 'a', files, (g) => [g], 1),
    reply = { test: 'ok', edits: [{ path: 'b' }], remaining: '' };
  assert.equal(lane.next, 1);
  assert.ok(lanes.usable(lane, f, reply, files, new Map(files)));
  assert.equal(lanes.usable(lane, f, reply, files, new Map([['b', {}]])), false);
  assert.equal(lanes.usable(lane, f, { ...reply, edits: [{ path: 'a' }] }, files, files), false);
  f.prior[1] = true;
  assert.equal(lanes.usable(lane, f, reply, files, files), false);
  assert.equal(
    lanes.pick(f, 'a', files, (g) => [g], 0),
    undefined,
  );
  assert.equal(
    lanes.partner(['A', 'gpt-X'], 'A', () => false, []),
    undefined,
  );
  assert.equal(
    lanes.partner(['A', 'B'], 'A', () => true, []),
    undefined,
  );
});
test('Two code proposals run concurrently without Codex, with separate tests and reviews', async (t) => {
  const plan = require('../src/projects/self-plan.cjs'),
    check = require('../src/projects/self-check.cjs'),
    work = require('../src/ai/self-work.cjs');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'universe-pair-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const folder of ['tests', 'ui']) fs.mkdirSync(path.join(dir, folder));
  const files = new Map(
    ['ui/first.js', 'ui/second.js'].map((name) => {
      fs.writeFileSync(path.join(dir, name), 'const n = 1;');
      return [name, require('../src/projects/project-files.cjs').read(dir, name)];
    }),
  );
  t.mock.method(plan, 'inventory', () => new Map(files));
  t.mock.method(plan, 'rank', ({ title }) =>
    title === '- second' ? ['ui/second.js'] : ['ui/first.js'],
  );
  t.mock.method(check, 'stage', () => dir);
  const ctrl = new AbortController(),
    probes = [],
    reviews = [];
  t.mock.method(check, 'runTests', async (d, s, p) => {
    probes.push(p);
    return 1;
  });
  const j = {
    selfEdit: true,
    withoutCodex: true,
    task: 'Alleen een preview\n1. PROGRAMMING\n- first\n- second\n2. OTHER SECTION\n- next',
    team: [{}],
    council: {},
  };
  let peak = 0,
    running = 0,
    calls = 0;
  await assert.rejects(
    work.run({
      dir,
      j,
      models: ['Gemini', 'Qwen Coder 7B', 'gpt-6'],
      specialists: { plan: async () => true, write: (m, input, bg, fn) => fn(m, input) },
      signal: ctrl.signal,
      allowed: () => true,
      save() {},
      ask: async (m, p) => {
        if (++calls > 5) ctrl.abort();
        if (p.startsWith('Independent code review.')) {
          reviews.push(p);
          if (reviews.length === 2) ctrl.abort();
          return JSON.stringify({ safe: true, verified: false, missing: 'more' });
        }
        peak = Math.max(peak, ++running);
        await new Promise((r) => setImmediate(r));
        running--;
        const name = m === 'Gemini' ? 'ui/first.js' : 'ui/second.js';
        return JSON.stringify({
          edits: [{ path: name, start: 1, end: 1, code: 'const n = 2;' }],
          test: 'assert.ok("' + name + '")',
          remaining: '',
        });
      },
    }),
    /abort/i,
  );
  assert.equal(peak, 2);
  assert.equal(j.council.steps[0].parallelItems, 1);
  assert.equal(reviews.length, 2);
  assert.match(reviews[0], /ui\/first.js/);
  assert.match(reviews[1], /ui\/second.js/);
  assert.ok(probes.some((t) => t?.includes('ui/second.js')));
});
test('Zoom keeps all shapes centered down to 30 percent and preserves maximum', () => {
  const src = fs.readFileSync(path.join(__dirname, '../ui/brain/scene.js'), 'utf8');
  const env = {
    centerX: 100,
    centerY: 100,
    width: 200,
    height: 200,
    target: 2,
    focusItem: {},
    toX: 40,
    toY: 90,
    clamp: (n, l, h) => Math.max(l, Math.min(n, h)),
    zoomChanged() {},
    invalidate() {},
  };
  require('node:vm').runInNewContext(
    src.slice(src.indexOf('function change(n,'), src.indexOf('function home()')),
    env,
  );
  env.change(0.01, 12, 16);
  assert.deepEqual([env.target, env.toX, env.toY, env.focusItem], [0.3, 0, 0, null]);
  env.change(9);
  assert.equal(env.target, 7);
});
test('Topic lookups run in pairs, keep source order and deduplicate', async () => {
  let active = 0,
    peak = 0;
  const result = await require('../src/learning/learning-topics.cjs').plan(
    ['aardvark', 'platypus', 'aardvark'],
    [],
    signal,
    async (url) => {
      if (!url.includes('wikipedia.org')) return {};
      peak = Math.max(peak, ++active);
      const q = new URL(url).searchParams.get('q');
      await new Promise((r) => setTimeout(r, q === 'aardvark' ? 20 : 1));
      active--;
      return { pages: [{ title: q, key: q }] };
    },
  );
  assert.equal(peak, 2);
  assert.deepEqual(
    result.queue.map((x) => x.title),
    ['aardvark', 'platypus'],
  );
});
