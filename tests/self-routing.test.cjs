const test = require('node:test'),
  assert = require('node:assert/strict');
const { chooseModel, focusGroups } = require('../src/ai/self-work.cjs');
test('Nieuwe ronde wisselt vastgelopen eisen zonder bewijs kwijt te raken', () => {
  const groups = ['a', 'b', 'c'],
    step = { attempts: 5, evidence: { 1: {} } };
  assert.deepEqual(focusGroups(groups, step), ['Group 2 c', 'Group 0 a']);
  assert.deepEqual(focusGroups(groups, { ...step, requests: [{ line: 10 }] }), [
    'Group 0 a',
    'Group 2 c',
  ]);
});
test('Ook derde en vierde model kunnen helpen en een andere AI controleert indien beschikbaar', () => {
  const models = ['A', 'B', 'C', 'D'];
  for (const [i, name] of models.entries()) {
    assert.equal(chooseModel(models, i), name);
    assert.notEqual(chooseModel(models, i, name), name);
  }
  assert.equal(chooseModel(['A'], 2, 'A'), 'A');
});
