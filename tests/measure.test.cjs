const test = require('node:test'),
  assert = require('node:assert/strict');
const { codexResult } = require('../src/usage/measure.cjs');
const { options } = require('../src/ai/answers.cjs');
test('Codex uses all completed turns and never duplicates cache or reasoning', () => {
  const input = [
    { type: 'item.completed', item: { type: 'agent_message', text: 'start' } },
    {
      type: 'turn.completed',
      usage: {
        input_tokens: 16123,
        cached_input_tokens: 11904,
        output_tokens: 33,
        reasoning_output_tokens: 14,
      },
    },
    { type: 'item.completed', item: { type: 'agent_message', text: 'klaar' } },
    { type: 'turn.completed', usage: { input_tokens: 18, output_tokens: 3 } },
  ]
    .map((e) => JSON.stringify(e))
    .join('\n');
  assert.deepEqual(codexResult(input), { answer: 'klaar', error: '', tokens: 16177 });
  assert.equal(
    codexResult('{"type":"turn.failed","error":{"message":"quota exceeded"}}').error,
    'quota exceeded',
  );
});
test('Gemini Flash-Lite option is explicit or a text backup with a configured key', () => {
  const m = 'Gemini 3.5 Flash-Lite';
  assert.equal(options(m, true, false, false, 'test')[0], m);
  assert.ok(options('Hybride', true, false, false, 'test').includes(m));
  assert.ok(!options('Hybride', false, false, false, 'test').includes(m));
});
