const { requested, snapshot, validate } = require('../src/projects/self-edit.cjs');
const test = require('node:test'),
  assert = require('node:assert/strict');
test('Een losse vraag blijft een vraag en alleen getoonde Universe-code mag wijzigen', () => {
  assert.ok(requested('/universe verbeter de modellen'));
  assert.ok(requested('pas jezelf aan zodat mijn chat werkt'));
  assert.ok(!requested('Hoe gebruikt Universe zijn modellen?'));
  assert.ok(!requested('verander Universe niet'));
  const s = snapshot('src/chat/chat.cjs');
  validate(s.files, s);
  assert.throws(() => validate([{ name: 'data/private.txt', hash: null }], s));
  assert.throws(() => validate([{ ...s.files[0], hash: 'ander' }], s));
});

test('De invoer in losse chat geeft dezelfde keuze als de server', () => {
  const script = require('node:fs').readFileSync(
    require('../src/core/root.cjs') + '/ui/app/app.js',
    'utf8',
  );
  const expr = script
    .split('editingUniverse =')[1]
    .split('build = !studio')[0]
    .trim()
    .replace(/,$/, '');
  for (const task of [
    '/universe wijzig de chat',
    'Hoe werkt Universe?',
    'pas jezelf aan',
    'verbeter Universe',
    'ik wil dat je universe verandert',
  ]) {
    assert.equal(
      require('node:vm').runInNewContext(expr, {
        task,
        job: () => ({ standalone: true }),
        studio: null,
      }),
      requested(task),
    );
  }
});
