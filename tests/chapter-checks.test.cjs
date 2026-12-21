const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { pairs, contracts, cooldowns } = require('../src/ai/chapter-checks.cjs');
const { runTests } = require('../src/projects/self-check.cjs');
const signal = new AbortController().signal;
test('Modelpauze blijft na hervatten gelden en groeit bij herhaling', () => {
  let time = 1000;
  const state = {};
  const setup = () => cooldowns(state, ['A', 'B'], {}, () => time);
  let pool = setup();
  pool.record('A', Error('429'));
  assert.equal(setup().down.get('A'), 121000);
  assert.equal(setup().down.has('B'), false);
  time = 122000;
  pool = setup();
  assert.equal(pool.down.size, 0);
  pool.record('A', Error('quota'));
  assert.equal(pool.down.get('A'), 362000);
  pool.record('B', Object.assign(Error('429'), { retryAfterMs: 600000 }));
  assert.equal(setup().down.get('B'), 722000);
});
test('Parallelle controles wachten ook bij fouten op beide uitkomsten', async () => {
  let done = false;
  await assert.rejects(
    pairs(
      [1, 2, 3],
      async (n) => {
        if (n === 1) throw Error('eerste');
        await new Promise((r) => setTimeout(r, 10));
        done = n === 2;
      },
      signal,
    ),
    /eerste/,
  );
  assert.ok(done);
});
test('Onafhankelijke probes houden eigen resultaat en eerdere verwachting', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'chapter-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const folder of ['tests', 'ui']) fs.mkdirSync(path.join(dir, folder));
  fs.writeFileSync(path.join(dir, 'ui', 'x.js'), 'ok');
  const code =
    "const fs=require('node:fs'),assert=require('node:assert/strict');\nconst text=fs.readFileSync('ui/x.js','utf8');\nassert.equal(text,'ok');";
  fs.writeFileSync(path.join(dir, 'tests', 'self-0-73.test.cjs'), code);
  assert.match(
    contracts(dir, 0, ['ui/x.js'], 'Regression in self-0-73.test.cjs · Assertion line 3'),
    /assert.equal/,
  );
  assert.equal(contracts(dir, 0, ['ui/y.js'], ''), '');
  const [a, b] = await Promise.allSettled([
    runTests(dir, signal, code),
    runTests(dir, signal, code.replace("'ok'", "'wrong'")),
  ]);
  assert.equal(a.status, 'fulfilled', String(a.reason));
  assert.equal(b.status, 'rejected');
  assert.match(b.reason.message, /Assertion line 3/);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'tests')), ['self-0-73.test.cjs']);
});
test('Ook opgesplitste bestandspaden tellen mee', () => {
  assert.deepEqual(
    require('../src/projects/system-tests.cjs').dependencies(
      "path.join(__dirname,'..','ui','app','app.js')",
    ),
    ['ui/app/app.js'],
  );
});
