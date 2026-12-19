const test = require('node:test');
const assert = require('node:assert/strict');
const { proposal, receipt } = require('../src/ai/studio-output.cjs');
const { work } = require('../src/ai/studio-work.cjs');
const tool = (name, read, ...keys) => ({
  name,
  read,
  schema: {
    properties: Object.fromEntries(['studio_id', 'datamodel_type', ...keys].map((k) => [k, {}])),
  },
});
const tools = [
  tool('execute_luau', false, 'code'),
  tool('script_read', true, 'target_file'),
  tool('multi_edit', false, 'file_path', 'edits', 'className'),
  tool('insert_asset', false, 'id'),
];
test('local reply formats allow only available actions, without target fields or premature completion', () => {
  const form = proposal(tools);
  assert.equal(form.type, 'studio-proposal');
  assert.deepEqual(
    form.schema.oneOf.map((opt) => opt.properties.tool.const),
    ['script_read', 'multi_edit', 'multi_edit', 'execute_luau'],
  );
  assert.doesNotMatch(JSON.stringify(form), /studio_id|datamodel_type|insert_asset|done/);
  const late = proposal(tools, { read: false, allowFinish: true });
  assert.match(JSON.stringify(late), /done/);
  assert.doesNotMatch(JSON.stringify(late), /script_read/);
  assert.doesNotMatch(JSON.stringify(receipt()), /execute_luau|tool/);
  assert.equal(
    proposal([tool('multi_edit', false, 'file_path'), tool('execute_luau', true, 'code')]),
    false,
  );
});
test('local proposals pass the same parser and cannot call a tool through a report', async () => {
  const formats = [],
    dispatches = [];
  const answer = await work({
    signal: new AbortController().signal,
    policy: { work: true },
    task: 'Bouw de basis en maak daarna de brug.',
    models: ['local'],
    eligible: () => true,
    failed() {},
    phase() {},
    session: {
      tools,
      async perform(name, args) {
        dispatches.push([name, args]);
        return { snapshot: 'Now', result: 'nil', check: 'ok', label: 'Bouw', message: 'Bouw' };
      },
    },
    options() {
      return {
        compact: true,
        context: 'Studio',
        ask: async (input, format) => {
          formats.push(format);
          if (formats.length === 1)
            return JSON.stringify({
              tool: 'execute_luau',
              args: { studio_id: 'wrong', code: 'x' },
            });
          if (formats.length === 2)
            return JSON.stringify({ tool: 'execute_luau', args: { code: 'build()' } });
          return JSON.stringify({ done: true, summary: 'Klaar', open: 'Meer testen' });
        },
      };
    },
  });
  assert.match(answer, /Meer testen/);
  assert.equal(formats.length, 3);
  assert.doesNotMatch(JSON.stringify(formats[0]), /done/);
  assert.match(JSON.stringify(formats[2]), /done/);
  assert.deepEqual(dispatches, [['execute_luau', { code: 'build()' }]]);
});
