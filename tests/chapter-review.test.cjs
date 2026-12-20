const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { review } = require('../src/ai/chapter-review.cjs');
test('Een hoofdstuk vereist herhaald testbewijs en een positieve eindbeoordeling', async (t) => {
  const dest = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'chapter-'));
  t.after(() => fs.rmSync(dest, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dest, 'tests'));
  const filename = 'self-2-3.test.cjs',
    assertion = 'assert.equal(result,2)';
  fs.writeFileSync(path.join(dest, 'tests', filename), assertion);
  const step = { title: 'Memory', evidence: { 0: { filename, assertion } } };
  let tests = 0,
    reviews = 0;
  const opt = {
    dest,
    index: 2,
    step,
    targets: ['Memory'],
    signal: new AbortController().signal,
    runTest: async () => ++tests,
    ask: async () => {
      reviews++;
      return { safe: true, verified: true, missing: '' };
    },
  };
  assert.ok((await review(opt)).passed);
  assert.equal(tests, 1);
  assert.equal(reviews, 1);
  assert.equal((await review({ ...opt, ask: async () => ({ verified: true }) })).passed, false);
  assert.equal(await review({ ...opt, runTest: async () => 0 }), undefined);
  assert.equal(await review({ ...opt, index: 1 }), undefined);
  assert.equal(await review({ ...opt, targets: ['Memory', 'Missing'] }), undefined);
  assert.equal(reviews, 1);
});
