const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const { previousTests, evidenceFor, requirements } = require('../src/ai/self-work.cjs');
test('Nummering houdt ook de laatste vier controles voorbij teken 1200 vast', () => {
  const groups = requirements(
    '19. FINAL CHECKS\n' +
      Array.from(
        { length: 20 },
        (_, i) => i + 1 + '. ' + 'detail '.repeat(11) + 'check ' + (i + 1),
      ).join('\n'),
  );
  assert.equal(groups.length, 5);
  assert.match(groups[4], /check 20/);
});
test('Alleen opnieuw geslaagde deeltests uit dezelfde stap mogen meetellen', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'review-replay-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'tests'));
  for (const [file, code] of [
    ['1-1', 'assert.equal(loaded, 42)'],
    ['1-2', 'assert.equal(loaded, 43)'],
    ['11-1', 'assert.equal(loaded, 44)'],
  ])
    fs.writeFileSync(path.join(dir, 'tests', 'self-' + file + '.test.cjs'), code);
  const replay = await previousTests(
    dir,
    1,
    new AbortController().signal,
    'loaded',
    async (_, signal, code) => {
      if (code.includes('43')) throw Error('failed');
      return 1;
    },
  );
  assert.deepEqual([...replay.keys()], ['self-1-1.test.cjs']);
  const proof = {
    safe: true,
    evidence: [
      { group: 0, filename: 'self-1-1.test.cjs', assertion: 'assert.equal(loaded, 42)' },
      { group: 1, filename: 'self-1-2.test.cjs', assertion: 'assert.equal(loaded, 43)' },
    ],
  };
  assert.deepEqual(Object.keys(evidenceFor(['a', 'b'], {}, proof, '', 'other', replay)), ['0']);
});
