const test = require('node:test'),
  assert = require('node:assert/strict');
const { duplicate } = require('../src/learning/duplicate.cjs');
test('Dezelfde kennis uit een tweede bron telt niet opnieuw', () => {
  const text = 'Unit tests check the expected behavior of individual functions before deployment.';
  const facts = [{ text, key: '1' }];
  assert.ok(duplicate(facts, '2', text.toUpperCase().replaceAll(' ', '  ')));
  assert.ok(duplicate(facts, '2', 'Automated ' + text));
  assert.ok(!duplicate(facts, '2', 'Never ' + text));
  assert.ok(!duplicate(facts, '2', 'Version 2 ' + text));
  assert.ok(!duplicate(facts, '1', text));
});
