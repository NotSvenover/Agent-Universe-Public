const assert = require('node:assert/strict');
const test = require('node:test');
const { parse, propose } = require('../src/ai/studio-plan.cjs');
const tools = ['script_read', 'execute_luau'].map((name, i) => ({
  name,
  read: i === 0,
  schema: {
    properties: { studio_id: {}, [i ? 'code' : 'target_file']: {} },
    required: ['studio_id', i ? 'code' : 'target_file'],
  },
}));
function simulation(answers) {
  const prompts = [],
    steps = [],
    reads = [];
  const job = {
    task: 'Hoe werkt de winkel?',
    context: 'Workspace.Store',
    advice: 'Onderzoek ShopScript',
    signal: new AbortController().signal,
    session: {
      tools,
      async read(name, args) {
        reads.push([name, args]);
        return 'ShopScript.Price = 10';
      },
    },
    ask: async (prompt) => {
      prompts.push(prompt);
      return answers.shift();
    },
    phase: (p) => steps.push(p),
  };
  return { job, prompts, steps, reads };
}
test('Studio answers use the selected game, previous chat, team advice and actual read results', async () => {
  const { job, prompts, reads } = simulation([
    '{"tool":"script_read","args":{"target_file":"ShopScript"}}',
    '{"answer":"De prijs is 10."}',
  ]);
  assert.deepEqual(await propose(job), { answer: 'De prijs is 10.' });
  assert.deepEqual(reads, [['script_read', { target_file: 'ShopScript' }]]);
  assert.match(prompts[0], /Workspace.Store/);
  assert.match(prompts[0], /Onderzoek ShopScript/);
  assert.match(prompts[1], /ShopScript.Price = 10/);
});
test('Studio only proposes a single validated tool and cannot select a different window', async () => {
  for (const body of [
    { tool: 'hidden', args: {} },
    { tool: 'execute_luau', args: { studio_id: 'other', code: 'x' } },
    { tool: 'execute_luau', args: {} },
    { tool: 'execute_luau', args: { code: 'x' }, answer: 'done' },
    { answer: 'done', actions: [] },
  ])
    assert.throws(() => parse(JSON.stringify(body), tools));
  const { job, reads, prompts } = simulation([
    'not json',
    '{"tool":"execute_luau","args":{"code":"return 1"}}',
  ]);
  job.task = 'Voer in Studio de test uit';
  assert.deepEqual(await propose(job), {
    tool: 'execute_luau',
    args: { code: 'return 1' },
    read: false,
  });
  assert.equal(prompts.length, 2);
  assert.deepEqual(reads, []);
  assert.equal(parse('{"parts":[{}]}', tools).tool, 'build_parts');
});
test('Studio read planning is bounded and honours stop before a provider or tool', async () => {
  const { job, reads } = simulation(
    Array(5).fill('{"tool":"script_read","args":{"target_file":"ShopScript"}}'),
  );
  await assert.rejects(propose(job), /al opgehaald/);
  assert.equal(reads.length, 1);
  job.signal = AbortSignal.abort();
  await assert.rejects(propose(job), { name: 'AbortError' });
});
