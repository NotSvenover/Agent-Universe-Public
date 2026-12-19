const assert = require('node:assert/strict');
const test = require('node:test');
const { work } = require('../src/ai/studio-work.cjs');
const { intent } = require('../src/projects/studio-intent.cjs');

const task = 'Bouw een brug en maak daarna de oprit.';
const build = (name) =>
  JSON.stringify({ parts: [{ name, pos: [0, 1, 1], size: [8, 2, 8], rgb: [5, 55, 90] }] });
const done = JSON.stringify({ done: true, summary: 'De brug en de oprit staan in de wereld.' });
function setup(source, opts = {}) {
  const issued = [],
    attempts = [],
    started = [];
  const data = {
    task,
    policy: intent(task),
    signal: new AbortController().signal,
    session: {
      tools: [
        { name: 'execute_luau', read: false, schema: { properties: { studio_id: {}, code: {} } } },
      ],
      async perform(tool, args) {
        const name = args.parts[0].name;
        issued.push(name);
        if (opts.drop) throw Error('Studio-verbinding onderbroken');
        return {
          snapshot: 'Workspace.' + name,
          result: name,
          label: 'Geplaatst ' + name,
          check: 'Teruggelezen',
        };
      },
    },
    models: ['a', 'b', 'c'],
    eligible: (m) => m !== 'c',
    phase() {},
    failed: (m) => attempts.push(m),
    options(model, snapshot) {
      return {
        context: snapshot || 'Workspace',
        ask: async (input) => {
          started.push(model);
          const response = source.shift();
          if (response instanceof Error) throw response;
          if (model === 'b' && issued.length === 1) assert.match(input, /Workspace.Bridge/);
          return response;
        },
      };
    },
  };
  return { data, issued, attempts, started };
}
test('An unavailable executor hands off the next proposal with the observed world and never replays the prior write', async () => {
  const { data, issued, attempts, started } = setup([
    build('Bridge'),
    new Error('HTTP 429'),
    build('Ramp'),
    done,
  ]);
  const result = await work(data);
  assert.match(result, /oprit/);
  assert.deepEqual(issued, ['Bridge', 'Ramp']);
  assert.deepEqual(attempts, ['a']);
  assert.deepEqual(started, ['a', 'a', 'b', 'b']);
});
test('An uncertain Studio response stops immediately without another provider', async () => {
  const { data, issued, started } = setup([build('Bridge'), build('Ramp')], { drop: true });
  await assert.rejects(work(data), /onderbroken/);
  assert.deepEqual(issued, ['Bridge']);
  assert.deepEqual(started, ['a']);
});
test('A requested single action does not start a second write and a limit cannot be reported as completion', async () => {
  const single = setup([build('Bridge'), build('Ramp')]);
  single.data.policy.single = true;
  await work(single.data);
  assert.deepEqual(single.issued, ['Bridge']);
  const many = setup([build('Bridge'), build('Ramp')]);
  await assert.rejects(work({ ...many.data, limit: 1 }), /grens/);
  assert.deepEqual(many.issued, ['Bridge']);
});
test('If Studio exposes no write tools, the blocker comes from the live session', async () => {
  const { data, started } = setup([]);
  data.session.tools = [{ name: 'script_read', read: true }];
  await assert.rejects(work(data), /geen bewerkfuncties/);
  assert.deepEqual(started, []);
});
