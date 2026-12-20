const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { verify } = require('../src/ai/affected-tests.cjs');
test('Een fout in een eerder hoofdstuk blokkeert de wijziging voor opslag', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'affected-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'tests'));
  for (const [i, n] of ['ui/brain/memory.js', 'src/ai/fleet.cjs'].entries())
    fs.writeFileSync(
      path.join(dir, 'tests', 'self-' + i + '-4.test.cjs'),
      "require('../" + n + "')",
    );
  const signal = new AbortController().signal;
  const edits = [{ name: 'ui/brain/memory.js' }];
  const seen = [];
  await verify(dir, edits, signal, async (d, s, b) => seen.push(b));
  assert.deepEqual(seen, ["require('../ui/brain/memory.js')"]);
  await assert.rejects(
    verify(dir, edits, signal, async () => {
      throw Error('missing key');
    }),
    /self-0-4.*missing key/,
  );
  await verify(dir, edits, signal, async () => assert.fail(), seen[0]);
});
test('Systeemtest wijst de fout aan en controleert alleen de gekozen suite opnieuw', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'system-check-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const folder of ['src', 'tests']) fs.mkdirSync(path.join(dir, folder));
  const file = 'daily-budget.test.cjs',
    name = 'src/budget.cjs',
    signal = new AbortController().signal;
  const check = require('../src/projects/self-check.cjs');
  fs.writeFileSync(path.join(dir, name), 'module.exports=14');
  fs.writeFileSync(
    path.join(dir, 'tests', file),
    "const assert=require('node:assert/strict');require('node:test')('budget',()=>assert.equal(require('../src/budget.cjs'),12.5))",
  );
  const failure = (e) => {
    assert.equal(e.regressions[0].file, file);
    assert.deepEqual(e.regressions[0].paths, [name]);
    assert.ok(e.regressions[0].system);
    return true;
  };
  await assert.rejects(check.runTests(dir, signal), failure);
  await assert.rejects(verify(dir, [{ name }], signal, check.runTests), failure);
  await assert.rejects(check.runTests(dir, signal, undefined, ['../' + file]), /Ongeldige/);
  await assert.rejects(check.runTests(dir, signal, undefined, ['self-0-1.test.cjs']), /Ongeldige/);
  fs.writeFileSync(path.join(dir, name), 'module.exports=12.5');
  assert.equal(await check.runTests(dir, signal, undefined, [file]), 1);
});
