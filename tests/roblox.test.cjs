const test = require('node:test');
const assert = require('node:assert/strict');
const { build, create, studios } = require('../src/projects/roblox.cjs');
const reply = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data) }] });
const part = { name: 'Brug', pos: [0, 6, 0], size: [16, 1, 6], rgb: [0, 140, 200] };
const fake = (name, ...keys) => ({
  name,
  inputSchema: {
    properties: Object.fromEntries(['studio_id', ...keys].map((k) => [k, {}])),
    required: ['studio_id', ...keys],
  },
});
async function fixture(t) {
  const area = { id: '1234', placeId: 80, name: 'Testwereld', mode: 'Edit' };
  const calls = [],
    answers = [];
  const tools = [
    fake('get_studio_state'),
    fake('search_game_tree', 'datamodel_type'),
    fake('execute_luau', 'datamodel_type', 'code'),
    fake('save_place'),
    fake('open_cloud_invoke', 'endpoint'),
    fake('multi_edit', 'edits'),
    fake('unknown'),
  ];
  let live = false,
    now = 0;
  const rpc = {
    alive: () => live,
    close: () => (live = false),
    tools,
    call: async (name, args) => {
      if (name === 'list_roblox_studios') return reply([area]);
      calls.push({ name, args });
      return reply({ name: 'Testmap' });
    },
  };
  const server = create({
    connect: async () => {
      live = true;
      return rpc;
    },
    models: () => ['Qwen Coder 3B'],
    generate: async () => JSON.stringify(answers.shift()),
    counters: { tokens() {}, record: (_m, fn) => fn() },
    clock: () => now,
  });
  t.after(() => server.disconnect());
  assert.equal((await server.action({ key: 'status' })).connected, false);
  assert.equal(live, false);
  const info = await server.action({ key: 'connect' });
  assert.equal(info.studios[0].id, area.id);
  const run = (name, args = {}, mode = 'build') =>
    server.action({ key: 'tool', items: { studio: area.id, name, args, mode } });
  const plan = (mode = 'build') =>
    server.action({
      key: 'plan',
      task: 'Een brug',
      model: 'Qwen Coder 3B',
      items: { studio: area.id, mode },
    });
  const decide = (id, approved = true) =>
    server.action({ key: 'decide', id, approved, items: { name: 'unknown' } });
  return { calls, area, answers, run, plan, decide, server, later: () => (now += 91000) };
}
test('Studio herkent JSON in tekst en gestructureerde antwoorden', () => {
  assert.equal(studios(reply({ studios: [{ id: 'a', name: 'A' }] }))[0].id, 'a');
  assert.equal(studios({ structuredContent: [{ id: 'b', name: 'B' }] })[0].name, 'B');
});
test('Een opdracht leest alleen de gekozen plaats en stuurt een vast bouwrecept', async (t) => {
  const { run, calls, area } = await fixture(t);
  await run('search_game_tree', { studio_id: 'ander', datamodel_type: 'Server' }, 'read');
  assert.deepEqual(calls[0].args, { studio_id: '1234', datamodel_type: 'Edit' });
  await assert.rejects(run('build_parts', { parts: [part] }, 'read'));
  await run('build_parts', { parts: [part] });
  assert.equal(calls[1].name, 'execute_luau');
  assert.match(calls[1].args.code, /Instance.new\("Part"\)/);
  assert.ok(!calls[1].args.code.includes('Destroy'));
  area.mode = 'Play';
  await assert.rejects(run('build_parts', { parts: [part] }));
  assert.equal(calls.length, 2);
});
test('Vaste bouwstenen kunnen geen vrije Luau, vreemde namen of ongeldige waarden bevatten', () => {
  for (const invalid of [
    { name: '");game:ClearAllChildren()--' },
    { size: [0, 8, 2] },
    { rgb: [250, 'x', 9] },
    { pos: [Infinity, 1, 2] },
    { shape: 'Script' },
  ]) {
    assert.throws(() => build([{ ...part, ...invalid }]));
  }
  assert.throws(() => build(Array(41).fill(part)));
});
test('Verwijderen, publiceren, scriptwijzigingen en nieuwe tools wachten op akkoord', async (t) => {
  const { run, decide, calls } = await fixture(t);
  for (const [name, args] of [
    ['execute_luau', { code: 'print("voorbeeld")' }],
    ['open_cloud_invoke', { endpoint: 'voorbeeld' }],
    ['save_place', {}],
    ['multi_edit', { edits: [] }],
    ['unknown', {}],
  ]) {
    await assert.rejects(run(name, args, 'read'));
    const { proposal: p } = await run(name, args);
    assert.equal(p.tool, name);
    await decide(p.ticket, false);
    await assert.rejects(decide(p.ticket));
  }
  assert.equal(calls.length, 0);
});
test('Het akkoord is eenmalig en gebonden aan de gekozen plaats en argumenten', async (t) => {
  const { run, decide, calls, area, later } = await fixture(t);
  const ask = async () => (await run('execute_luau', { code: 'return 42' })).proposal.ticket;
  const first = await ask();
  await decide(first);
  await assert.rejects(decide(first));
  assert.equal(calls[0].args.code, 'return 42');
  const old = await ask();
  later();
  await assert.rejects(decide(old));
  const ticket = await ask();
  area.placeId = 900;
  await assert.rejects(decide(ticket));
  assert.equal(calls.length, 1);
});
test('Ook een lokaal model moet via dezelfde servercontrole', async (t) => {
  const { plan, answers, calls } = await fixture(t);
  answers.push(
    { tool: 'get_studio_state', args: {} },
    { tool: 'build_parts', args: { parts: [part] } },
  );
  await plan();
  assert.equal(calls.length, 2);
  answers.push({ tool: 'execute_luau', args: { code: 'return 2' } });
  const res = await plan();
  assert.equal(res.proposal.tool, 'execute_luau');
  assert.equal(calls.length, 2);
  answers.push({ tool: 'execute_luau', args: { code: 'return 2' } });
  await assert.rejects(plan('read'));
});

test('Alleen een volledig bouwrecept mag in bouwmodus uit een lokaal antwoord komen', async (t) => {
  const { plan, answers, calls } = await fixture(t);
  const recipe = { parts: [part] };
  const wrapped = { answer: JSON.stringify(recipe) };
  answers.push(
    recipe,
    wrapped,
    wrapped,
    { answer: JSON.stringify({ tool: 'execute_luau', args: { code: 'return 3' } }) },
    { answer: JSON.stringify({ parts: [{ ...part, name: 'invalid);' }] }) },
  );
  await plan();
  await plan();
  assert.equal(calls.length, 2);
  await plan('read');
  await plan();
  await assert.rejects(plan());
  assert.equal(calls.length, 2);
});
