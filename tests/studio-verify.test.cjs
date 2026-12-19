const test = require('node:test');
const assert = require('node:assert/strict');
const { request } = require('../src/projects/studio-checks.cjs');
const { create } = require('../src/projects/studio-scope.cjs');
const { select, design } = require('../src/ai/studio-scenarios.cjs');
const { work } = require('../src/ai/studio-work.cjs');
const path = 'ServerScriptService.Demo';
const tree = (scripts) =>
  JSON.stringify(scripts.map((fullPath) => ({ fullPath, className: 'Script' })));
function harness({
  task = 'Test de ronde en herstel de fouten',
  regression = false,
  stale = false,
  fail = false,
  drop = false,
  explicit,
  policy = {},
  enabled = true,
} = {}) {
  let source = 'return false',
    plays = 0,
    started = [],
    paths = [path],
    writes = 0,
    results = [];
  const qa = create({
    task,
    policy,
    explicit,
    enabled,
    request,
    raw: async (name, args) => {
      if (name === 'search_game_tree') return tree(paths);
      assert.ok(paths.includes(args.target_file));
      return '     1→' + source;
    },
    guard() {},
    canTest: () => true,
    run: async () => {
      plays++;
      if (regression && source !== 'return false')
        return { output: 'UV_CHECKS=[false]', errors: ['error'] };
      if (stale) source = 'return "user edit"';
      return { output: 'UV_CHECKS=[' + (!fail && source === 'return 1') + ']', errors: [] };
    },
    record: (checks) => results.push(checks),
  });
  const data = {
    task,
    session: {
      qa,
      tools: [{ read: false }],
      preflight() {},
      async perform(tool, args, phase, patch) {
        assert.equal(tool, 'multi_edit');
        await qa.verify(patch.path, patch.before);
        assert.equal(args.edits[0].old_string, source);
        writes++;
        if (drop) throw Error('Studio offline');
        source = patch.after;
        return { label: 'Script bewerkt', check: 'gelezen' };
      },
    },
    models: ['Codex', 'fast', 'backup'],
    signal: new AbortController().signal,
    eligible: (model) => model !== 'Codex',
    policy: { work: true, ...policy },
    phase() {},
    failed() {},
    options: (model) => ({
      compact: model === 'fast',
      ask: async (input, format) => {
        assert.equal(format, 'studio-repair');
        started.push(model);
        assert.match(input, /^You repair/);
        return JSON.stringify({
          patches: [{ file: 1, edits: [{ from: 1, to: 1, text: 'return ' + (writes + 1) }] }],
        });
      },
    }),
  };
  return {
    qa,
    run: () => work(data),
    state: () => ({ source, plays, started, writes, results }),
    setPaths: (list) => (paths = list),
  };
}
test('ordinary Dutch chat repairs only the tested scripts and respects unavailable providers', async () => {
  const h = harness();
  assert.match(await h.run(), /opnieuw getest/);
  assert.equal(h.state().plays, 2);
  assert.equal(h.state().writes, 1);
  assert.deepEqual(h.state().started, ['fast']);
  assert.equal(
    h.state().results[1].every((c) => c.pass),
    true,
  );
});
test('a concurrent human edit or a lost write result prevents replanning or blind replay', async () => {
  const h = harness({ stale: true });
  await assert.rejects(h.run(), /intussen veranderd/);
  assert.equal(h.state().writes, 0);
  const d = harness({ drop: true });
  await assert.rejects(d.run(), /offline/);
  assert.equal(d.state().writes, 1);
  assert.deepEqual(d.state().started, ['fast']);
});
test('test only, single edit and disabled automation never dispatch another edit', async () => {
  for (const option of [
    { task: 'Test de ronde' },
    { policy: { single: true } },
    { task: 'Test de ronde zonder reparaties' },
  ]) {
    const h = harness(option);
    await assert.rejects(h.run(), /geen extra bewerkingen/);
    assert.equal(h.state().plays, 1);
    assert.equal(h.state().writes, 0);
  }
  assert.equal(harness({ enabled: false }).qa, undefined);
  assert.equal(harness({ task: 'Maak de ronde zonder Play' }).qa, undefined);
  assert.throws(() => harness({ task: 'Wat staat er?', explicit: { paths: [path], checks: [] } }));
});
test('repairs terminate after three attempts and report outstanding failures', async () => {
  const h = harness({ fail: true });
  await assert.rejects(h.run(), /grens/);
  assert.equal(h.state().writes, 3);
  assert.equal(h.state().plays, 4);
});
test('builds find only their own new scripts, fail closed for ambiguous paths and never resurrect missing files', async () => {
  const h = harness({ task: 'Bouw de ronde' });
  await h.qa.track('execute_luau', { code: 's.Source="return true"' });
  const p = 'StarterPlayer.StarterPlayerScripts.Menu';
  h.setPaths([path, p]);
  assert.deepEqual(
    (await h.qa.load()).map((s) => s.path),
    [p],
  );
  h.setPaths([path, p, p]);
  await assert.rejects(h.qa.load(), /dubbel/);
  h.setPaths([path]);
  await assert.rejects(h.qa.load(), /ontbreekt/);
});
test('only evidenced inputs can be chosen for an explicit interactive Play test', () => {
  const scripts = [
    {
      path,
      text: 'local a = net:WaitForChild("Move")\nlocal b = net:WaitForChild("State")\na:FireServer("Jump")\na.OnServerEvent:Connect(function(p,v) if v == "Jump" then end end)\nb.OnClientEvent:Connect(show)',
    },
  ];
  const event = {
    kind: 'event',
    path: 'ReplicatedStorage.State',
    name: 'Sprong',
    send: { path: 'ReplicatedStorage.Move', args: ['Jump'] },
    rules: [{ field: 'jumped', equals: true }],
  };
  const json = JSON.stringify({ checks: [event] });
  assert.ok(design('Test het springen', scripts, true));
  assert.equal(select(json, scripts, true).length, 1);
  assert.deepEqual(select(json, scripts, false), []);
  assert.deepEqual(select(json.replace('Jump', 'Slide'), scripts, true), []);
  assert.deepEqual(select(json.replace('Move', 'Unknown'), scripts, true), []);
  assert.deepEqual(
    select(
      json,
      [
        {
          path,
          text:
            scripts[0].text +
            ' -- DataStoreService\nlocal store=game:GetService("DataStoreService")',
        },
      ],
      true,
    ),
    [],
  );
});

test('a worse verified state rolls back to the last better snapshot and repeats Play before stopping', async () => {
  const h = harness({ regression: true });
  await assert.rejects(h.run(), /grens/);
  const { source, plays, writes, results } = h.state();
  assert.equal(source, 'return false');
  assert.equal(plays, 7);
  assert.equal(writes, 6);
  assert.equal(results.at(-1).at(-1).pass, true);
});
