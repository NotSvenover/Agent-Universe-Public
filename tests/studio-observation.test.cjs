const test = require('node:test');
const assert = require('node:assert/strict');
const { work } = require('../src/ai/studio-work.cjs');
const read = JSON.stringify({
  tool: 'script_read',
  args: { target_file: 'ServerScriptService.Demo' },
});
test('a provider switch keeps read evidence only until the next write', async () => {
  const prompts = [],
    failures = [];
  let reads = 0,
    steps = 0;
  const tools = ['execute_luau', 'script_read'].map((name, n) => ({
    name,
    read: !!n,
    schema: { properties: { studio_id: {}, [n ? 'target_file' : 'code']: {} } },
  }));
  const answers = [
    read,
    null,
    read,
    JSON.stringify({ tool: 'execute_luau', args: { code: 'build()' } }),
    read,
    JSON.stringify({ done: true, summary: 'Klaar', open: '' }),
  ];
  await work({
    signal: new AbortController().signal,
    policy: { work: true },
    task: 'Bouw de basis en maak daarna de brug.',
    models: ['a', 'b'],
    eligible: () => true,
    failed: (m) => failures.push(m),
    phase() {},
    session: {
      tools,
      async read() {
        return 'fixture-version-' + ++reads;
      },
      async perform() {
        steps++;
        return { snapshot: 'fresh', result: 'nil', check: 'ok', label: 'Bouw', message: 'Bouw' };
      },
    },
    options: (model) => ({
      compact: model === 'b',
      context: 'Studio',
      ask: async (prompt) => {
        prompts.push(prompt);
        const out = answers.shift();
        if (!out) throw Error('HTTP 429');
        return out;
      },
    }),
  });
  assert.deepEqual(failures, ['a']);
  assert.equal(reads, 2);
  assert.equal(steps, 1);
  assert.match(prompts[2], /ServerScriptService.Demo\nfixture-version-1/);
  assert.match(prompts[3], /al opgehaald/);
  assert.doesNotMatch(prompts[4], /fixture-version-1/);
  assert.match(prompts[5], /fixture-version-2/);
});
