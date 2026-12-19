const test = require('node:test');
const assert = require('node:assert/strict');
const { create, buildRequest } = require('../src/projects/studio-session.cjs');
const roblox = require('../src/projects/roblox.cjs');

const parts = [{ name: 'Bridge', pos: [0, 1, 2], size: [8, 1, 2], rgb: [20, 120, 255] }];
function sandbox(multiple = false, auto = false) {
  let now = 0,
    alive = true;
  const windows = [{ id: 'one', name: 'Test', mode: 'Edit', placeId: 5 }];
  if (multiple) windows.push({ id: 'two', name: 'World 2', mode: 'Edit', placeId: 6 });
  const actions = [];
  const tools = ['search_game_tree', 'execute_luau', 'script_read'].map((name) => ({
    name,
    inputSchema: {
      properties: {
        studio_id: {},
        datamodel_type: {},
        max_depth: {},
        head_limit: {},
        code: {},
        target_file: {},
      },
    },
  }));
  const studio = roblox.create({
    models: () => [],
    clock: () => now,
    connect: async () => ({
      tools,
      alive: () => alive,
      close() {
        alive = false;
      },
      async call(name, args) {
        if (name === 'list_roblox_studios') return { structuredContent: windows };
        actions.push({ name, args });
        return {
          content: [
            {
              type: 'text',
              text: name === 'script_read' ? 'password = "this-is-a-test"' : 'Workspace.Bridge',
            },
          ],
        };
      },
    }),
  });
  const session = create({ studio, clock: () => now, automatic: () => auto });
  const j = { id: 'a', rootId: 'chat', task: auto ? 'Voer de controle uit' : 'Bouw een brug' };
  const ctrl = new AbortController();
  return {
    session,
    j,
    ctrl,
    actions,
    windows,
    expire() {
      now += 90001;
    },
    async begin(policy) {
      const { lease } = await session.connect('chat', multiple ? 'two' : undefined);
      session.attach(j, lease);
      return session.begin(j, ctrl.signal, policy);
    },
  };
}

test('Studio automatically selects one place, stays bound to its chat and keeps credentials and arguments out of turns', async () => {
  const { session, j, actions, begin } = sandbox();
  const runner = await begin();
  const { lease } = session.state();
  assert.throws(() => session.attach({ ...j, rootId: 'other' }, lease), /veranderd/);
  assert.throws(() => session.attach({ ...j }, 'stale'), /veranderd/);
  assert.throws(() => session.begin({ ...j }, new AbortController().signal), /verlopen/);
  assert.match(await runner.context(), /Workspace.Bridge/);
  assert.match(await runner.read('script_read', { target_file: 'Foo' }), /Afgeschermd/);
  await assert.rejects(runner.read('execute_luau', { code: 'foo' }), /leesfunctie/);
  assert.match(await runner.execute('build_parts', { parts }), /1 onderdeel geplaatst/);
  assert.equal(actions[2].name, 'execute_luau');
  assert.match(actions[2].args.code, /Instance.new/);
  await assert.rejects(runner.execute('build_parts', { parts }), /nieuwe actie/);
  assert.deepEqual(j.studio, { label: 'Test', attempted: true });
  runner.close();
  session.disconnect('chat', lease);
  assert.equal(session.state(), null);
});

test('multiple windows require a choice and the MCP target is checked again after approval', async () => {
  const { session, actions, windows, begin } = sandbox(true);
  assert.equal((await session.connect('chat')).choices.length, 2);
  assert.equal(session.state(), null);
  const runner = await begin();
  const out = runner.execute('execute_luau', { code: 'return 42', studio_id: 'one' });
  await new Promise(setImmediate);
  const { lease, approval } = session.state();
  assert.equal(approval.tool, 'execute_luau');
  assert.equal(actions.length, 0);
  assert.doesNotMatch(JSON.stringify(session.state()), /return 42/);
  assert.equal(session.preview('chat', lease, approval.ticket).arguments.studio_id, 'two');
  assert.throws(() => session.decide('other', lease, approval.ticket, true));
  assert.throws(() => session.decide('chat', lease, 'wrong', true));
  windows[1].placeId = 9;
  session.decide('chat', lease, approval.ticket, true);
  assert.throws(() => session.decide('chat', lease, approval.ticket, true));
  await assert.rejects(out, /veranderd/);
  assert.equal(actions.length, 0);
  runner.close();
});

test('declining, stopping, and stale approval cannot mutate a game', async () => {
  for (const kind of ['deny', 'stop', 'expired', 'approve']) {
    const { session, actions, begin, ctrl, expire } = sandbox();
    const runner = await begin();
    const out = runner.execute('execute_luau', { code: 'return 42' });
    await new Promise(setImmediate);
    const { lease, approval } = session.state();
    if (kind === 'expired') {
      expire();
      assert.throws(() => session.decide('chat', lease, approval.ticket, true), /verlopen/);
      ctrl.abort();
    } else if (kind === 'stop') ctrl.abort();
    else session.decide('chat', lease, approval.ticket, kind === 'approve');
    assert.match(await out, kind === 'approve' ? /uitgevoerd/ : /niet gewijzigd/);
    assert.equal(actions.length, kind === 'approve' ? 1 : 0);
    runner.close();
    session.disconnect('chat', lease);
  }
});

test('only explicit requests qualify for the fixed build recipe', async () => {
  assert.equal(buildRequest('Kun je een brug laten zien?'), false);
  assert.equal(buildRequest('Maak geen nieuw blok'), false);
  assert.equal(buildRequest('Maak een script voor een brug'), false);
  assert.equal(buildRequest('Plaats drie bomen'), true);
  const { session, actions, begin, j } = sandbox();
  j.task = 'Hoe maak ik een brug?';
  const runner = await begin();
  const out = runner.execute('build_parts', { parts });
  await new Promise(setImmediate);
  assert.equal(actions.length, 0);
  const { lease, approval } = session.state();
  session.decide('chat', lease, approval.ticket, false);
  assert.match(await out, /niet gewijzigd/);
  runner.close();
});

test('Opted-in executions re-read the game and only advance to distinct steps', async () => {
  const { session, j, begin, actions } = sandbox(false, true);
  const run = await begin({ work: true });
  const phase = () => {};
  await run.context();
  await run.perform('execute_luau', { code: 'return 1' }, phase);
  assert.equal(session.state().approval, undefined);
  assert.equal(session.state().automatic, true);
  await assert.rejects(run.perform('execute_luau', { code: 'return 1' }, phase), /al uitgevoerd/);
  const result = await run.perform('build_parts', { parts }, phase);
  assert.match(result.label, /geplaatst/);
  assert.deepEqual(
    actions.map((a) => a.name),
    ['search_game_tree', 'execute_luau', 'search_game_tree', 'execute_luau', 'search_game_tree'],
  );
  assert.ok(j.studio.steps.every((s) => s.checked));
  assert.doesNotMatch(JSON.stringify(j), /return 1|Instance.new/);
  run.close();
  assert.throws(() => session.validate(j), /nieuwe actie/);
});
test('A direct request cannot change the active Studio target or use a game while it is playing', async () => {
  for (const change of [{ placeId: 901 }, { mode: 'Play' }]) {
    const { begin, actions, windows } = sandbox(false, true);
    const run = await begin({ work: true });
    Object.assign(windows[0], change);
    await assert.rejects(
      run.perform('execute_luau', { code: 'return 2' }, () => {}),
      /veranderd|Edit/,
    );
    await assert.rejects(
      run.perform('execute_luau', { code: 'return 3' }, () => {}),
      /vorige actie/,
    );
    assert.equal(actions.length, 0);
    run.close();
  }
});
test('Preview requests override automatic mode and declining ends that sequence', async () => {
  const { session, begin, actions } = sandbox(false, true);
  const run = await begin({ work: true, review: true });
  const waiting = run.perform('build_parts', { parts }, () => {});
  await new Promise(setImmediate);
  const { lease, approval } = session.state();
  assert.ok(approval);
  session.decide('chat', lease, approval.ticket, false);
  assert.equal((await waiting).declined, true);
  await assert.rejects(
    run.perform('execute_luau', { code: 'return 1' }, () => {}),
    /vorige actie/,
  );
  assert.equal(actions.length, 0);
  run.close();
});
test('Studio limits direct changes to an actual task and refuses unrelated cloud, code imports or clearing a place', async () => {
  const { begin, actions } = sandbox(false, true);
  const run = await begin({ work: true, single: true });
  for (const code of [
    'workspace:ClearAllChildren()',
    'return require(123)',
    'game:HttpGet("example")',
  ]) {
    await assert.rejects(
      run.perform('execute_luau', { code }, () => {}),
      /deze game/,
    );
  }
  await assert.rejects(
    run.perform('open_cloud_invoke', { endpoint: 'test' }, () => {}),
    /beschikbaar/,
  );
  assert.equal(actions.length, 0);
  await run.perform('execute_luau', { code: 'return 42' }, () => {});
  await assert.rejects(
    run.perform('execute_luau', { code: 'return 43' }, () => {}),
    /enkele wijziging/,
  );
  run.close();
  const next = await sandbox(false, true).begin({ work: false });
  await assert.rejects(
    next.perform('execute_luau', { code: 'return 42' }, () => {}),
    /vraag/,
  );
  next.close();
});

test('A requested single playable installation cannot complete with a label or just decorative blocks', async () => {
  const { begin, actions, j } = sandbox(false, true);
  j.task = 'Bouw een speelbaar spel met scripts in één actie.';
  const run = await begin({ work: true, single: true });
  await assert.rejects(
    run.perform('build_parts', { parts }, () => {}),
    /scripts/,
  );
  await assert.rejects(
    run.perform('execute_luau', { code: 'return "Klaar"' }, () => {}),
    /gamescripts/,
  );
  assert.equal(j.studio.attempted, undefined);
  assert.equal(actions.length, 0);
  run.close();
});
