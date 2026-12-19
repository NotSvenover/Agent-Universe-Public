const test = require('node:test'),
  assert = require('node:assert/strict');
const { rank } = require('../src/projects/self-plan.cjs');
test('Live brain and duplicates prefer the actual implementation', () => {
  const files = new Map(
    [
      'ui/brain/memory.css',
      'ui/brain/memory.js',
      'ui/brain/scene.js',
      'src/learning/learning.cjs',
      'src/learning/duplicate.cjs',
    ].map((k) => [k, { text: '' }]),
  );
  assert.deepEqual(rank({ title: 'LIVE BRAIN VISUALIZATION', goal: '' }, files).slice(0, 2), [
    'ui/brain/memory.js',
    'ui/brain/scene.js',
  ]);
  assert.equal(
    rank({ title: 'ADVANCED DUPLICATE PREVENTION', goal: '' }, files)[0],
    'src/learning/duplicate.cjs',
  );
});
