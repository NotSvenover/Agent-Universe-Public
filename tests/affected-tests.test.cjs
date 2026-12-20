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
