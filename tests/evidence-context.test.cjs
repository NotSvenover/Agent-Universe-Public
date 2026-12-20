const { guide } = require('../src/ai/evidence-context.cjs');
const assert = require('node:assert/strict'),
  test = require('node:test');
test('Een volgende aanpak vindt echte API-paden zonder de toegestane inventaris te vergroten', () => {
  const paths = ['src/core.cjs', 'src/cache.cjs'];
  const samples = new Map([
    [
      'cache.test.cjs',
      "require('../src/cache.cjs');require('../src/other.cjs');assert.ok(cache.has(key))",
    ],
  ]);
  const first = guide('cache', samples, paths, 1);
  const second = guide('cache', samples, paths, 2);
  assert.deepEqual(first.paths, ['src/cache.cjs', 'src/core.cjs']);
  assert.deepEqual(second.paths, paths);
  assert.match(first.message, /cache.has/);
  assert.notEqual(first.message, second.message);
  assert.deepEqual(guide('unrelated', samples, paths, 1).paths, paths);
});
