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

test('Ver uit elkaar liggende regels in één bestand krijgen elk context binnen het bestaande budget', () => {
  const { context } = require('../src/ai/self-work.cjs');
  const name = 'src/test.cjs';
  const files = new Map([
    [
      name,
      {
        text: Array.from({ length: 4000 }, (_, i) => 'const example' + i + ' = "data";').join('\n'),
      },
    ],
  ]);
  const requested = [50, 1500, 3000, 4000].map((line) => ({ path: name, line }));
  const c = context(files, [name], { title: 'test', goal: 'example' }, requested, true);
  for (const { line } of requested) assert.ok(c.shown.get(name).has(line));
  assert.ok(c.body.length < 3400);
  assert.ok(!c.shown.get(name).has(1000));
});
