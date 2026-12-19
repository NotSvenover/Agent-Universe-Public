const test = require('node:test');
const assert = require('node:assert/strict');
const { work } = require('../src/ai/studio-work.cjs');
const write = (n) => JSON.stringify({ tool: 'execute_luau', args: { code: 'build(' + n + ')' } });
function fixture(responses, opts = {}) {
  const issued = [],
    prompts = [];
  return {
    issued,
    prompts,
    run: () =>
      work({
        limit: 2,
        task: 'Bouw de basis en maak daarna de brug.',
        signal: new AbortController().signal,
        policy: { work: true },
        models: ['first'],
        eligible: () => true,
        phase() {},
        failed() {},
        session: {
          tools: [{ name: 'execute_luau', schema: { properties: { studio_id: {}, code: {} } } }],
          async perform(name, args) {
            issued.push(args.code);
            return {
              snapshot: 'project',
              check: 'Gelezen',
              label: 'Bouw',
              message: 'Bouw',
              result: 'nil',
              changes: 'Nu ook zichtbaar: Workspace.New [Part]',
            };
          },
        },
        options: () => ({
          context: 'project',
          ask: async (p) => {
            prompts.push(p);
            return responses.shift();
          },
        }),
        ...opts,
      }),
  };
}
test('the executor sees remaining writes and real paths and can finish on the final allowed action', async () => {
  const x = fixture([
    write(1),
    write(2),
    JSON.stringify({ done: true, summary: 'De basis en de brug zijn gebouwd.', open: 'Speltest' }),
  ]);
  const answer = await x.run();
  assert.match(answer, /Nog open · Speltest/);
  assert.match(x.prompts[0], /Resterende Studio-stappen in dit bericht: 2/);
  assert.match(x.prompts[1], /Resterende Studio-stappen in dit bericht: 1/);
  assert.match(x.prompts[1], /Workspace.New \[Part\]/);
  assert.equal(x.prompts.length, 3);
  assert.match(x.prompts[2], /Alleen een verslag/);
  assert.deepEqual(x.issued, ['build(1)', 'build(2)']);
});
test('a report cannot dispatch another write or silently raise the call cap', async () => {
  for (const maxCalls of [2, 3]) {
    const x = fixture([write(1), write(2), write(3)], { maxCalls });
    await assert.rejects(x.run(), /grens/);
    assert.deepEqual(x.issued, ['build(1)', 'build(2)']);
    assert.equal(x.prompts.length, maxCalls);
  }
});
