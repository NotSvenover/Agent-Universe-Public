const test = require('node:test');
const assert = require('node:assert/strict');
const { validate, failure, explain } = require('../src/ai/chat-quality.cjs');
const { answer } = require('../src/ai/answers.cjs');
test('chat skips incomplete internal reasoning and preserves examples', () => {
  assert.throws(() => validate('<think>test'));
  assert.equal(validate('<think>x</think> 42'), '42');
  assert.equal(validate('Voorbeeld: <think>'), 'Voorbeeld: <think>');
  for (const [text, reason] of [
    ['Error: 429 key=secret', 'Limiet bereikt'],
    ['not logged in', 'Controleer aanmelding'],
    ['Error: fetch failed', 'Verbinding mislukt'],
  ]) {
    assert.throws(
      () => validate(text),
      (e) => failure(e) === reason,
    );
    assert.doesNotMatch(explain(reason), /secret/);
  }
});
test('fallback on empty first response and useful next step when both fail', async () => {
  const opts = {
    j: { task: 'getal', team: [{}] },
    signal: new AbortController().signal,
    save() {},
    counters: { record: (_, call) => call() },
    models: ['a', 'b'],
    generate: async (m) => (m === 'a' ? '' : '42'),
  };
  assert.equal(await answer(opts), '42');
  await assert.rejects(
    answer({ ...opts, generate: async () => 'Error: 401' }),
    /meld de dienst opnieuw aan/,
  );
});
test('repeat errors grouped and escaped', () => {
  const s = require('node:fs').readFileSync(require.resolve('../ui/workspace/files.js'), 'utf8');
  const group = require('node:vm').runInNewContext(
    s.slice(s.indexOf('  function attemptDetails'), s.indexOf('  function trace(j)')) +
      ';attemptDetails',
    { esc: (t) => t.replaceAll('<', '&lt;') },
  );
  const out = group(Array(12).fill({ model: '<local>', reason: 'Timeout' }));
  assert.match(out, /12 pogingen/);
  assert.equal(out.match(/Timeout/g).length, 1);
  assert.doesNotMatch(out, /<local>/);
});
