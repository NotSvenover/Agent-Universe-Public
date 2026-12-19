const test = require('node:test'),
  assert = require('node:assert/strict');
const { options, answer } = require('../src/ai/answers.cjs');
test('Hybride gebruikt Gemini en Copilot voor Codex', () => {
  for (const hold of [true, false])
    assert.deepEqual(options('Hybride', true, false, hold, 'test').slice(0, 2), [
      'Gemini',
      'GitHub Copilot',
    ]);
  assert.deepEqual(options('Codex', true, false, false, 'test'), []);
  assert.deepEqual(options('Codex', true, true, true, 'test'), ['Gemini']);
});
test('Copilot neemt projectcontext over na fout bij Gemini', async () => {
  const j = { id: 'test', task: 'Vraag', team: [{}] },
    calls = [];
  const result = await answer({
    j,
    input: 'Eerste regel' + 'x'.repeat(5000),
    models: ['Gemini', 'GitHub Copilot'],
    signal: new AbortController().signal,
    save() {},
    counters: { record: (m, f) => f() },
    generate: async (m, prompt) => {
      calls.push(m);
      if (m === 'Gemini') throw Error('HTTP 429');
      assert(prompt.includes('Eerste regel'));
      return 'Gelukt';
    },
  });
  assert.equal(result, 'Gelukt');
  assert.equal(j.team[0].model, 'GitHub Copilot');
  assert.equal(calls.length, 2);
});
test('Geen stille doorgifte van afbeeldingen naar tekstmodel', () => {
  assert.deepEqual(options('Hybride', false, true, true, 'video'), []);
});
