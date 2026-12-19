const test = require('node:test');
const assert = require('node:assert/strict');
const { work } = require('../src/ai/studio-work.cjs');
const { create } = require('../src/projects/studio-session.cjs');
const { checkAction } = require('../src/projects/studio-continuation.cjs');
const task = 'Bouw een nieuwe map en maak daarna de onderdelen.';
const broken = '\n'.repeat(23) + 'local missing=nil\nmissing.Name="Demo"';
const fix =
  'local f=game.ReplicatedStorage:FindFirstChild("Demo"); assert(f and f:IsA("Folder")); if not f:FindFirstChild("Event") then local e=Instance.new("RemoteEvent"); e.Name="Event"; e.Parent=f end';
const script = (code) => JSON.stringify({ tool: 'execute_luau', args: { code } });

async function fixture(t, flags = {}) {
  const issued = [],
    prompts = [],
    phases = [];
  let changed = false,
    allow = true;
  const content = (text) => ({ content: [{ type: 'text', text }] });
  const tool = (name, fields) => ({
    name,
    inputSchema: { properties: Object.fromEntries(['studio_id', ...fields].map((k) => [k, {}])) },
  });
  const studio = require('../src/projects/roblox.cjs').create({
    models: () => [],
    connect: async () => ({
      tools: [
        tool('search_game_tree', ['path', 'max_depth', 'head_limit']),
        tool('execute_luau', ['code']),
      ],
      alive: () => true,
      close() {},
      async call(name, args) {
        if (name === 'list_roblox_studios')
          return {
            structuredContent: [
              { id: 'one', mode: 'Edit', name: flags.switched && changed ? 'Other' : 'Place' },
            ],
          };
        if (name === 'search_game_tree') {
          const root = args.path;
          const rows = [{ fullPath: root, className: root }];
          if (root === 'ReplicatedStorage' && issued.length) {
            rows.push({ fullPath: root + '.Demo', className: 'Folder' });
            if (changed && flags.changed)
              rows.push({ fullPath: root + '.Unrelated', className: 'Folder' });
            if (issued.length > 1 && !flags.noChange)
              rows.push({ fullPath: root + '.Demo.Event', className: 'RemoteEvent' });
          }
          return content(
            (flags.partial && issued.length
              ? 'Note: Output limited to 90 nodes (results truncated)\n'
              : '') + JSON.stringify(rows),
          );
        }
        assert.equal(name, 'execute_luau');
        issued.push(args.code);
        if (flags.timeout) throw Error('timeout');
        if (issued.length === 1 || flags.repeat)
          return {
            ...content(
              'AssistantCommand:' +
                (issued.length === 1 ? 25 : 1) +
                ": attempt to index nil with 'Name'",
            ),
            isError: true,
          };
        return content('Event');
      },
    }),
  });
  const session = create({ studio, automatic: () => allow, testEnabled: () => !flags.disabled });
  const { lease } = await session.connect('chat');
  const job = { rootId: 'chat', id: 'job', task };
  session.attach(job, lease);
  const signal = new AbortController().signal;
  const policy = { work: true, review: false, single: !!flags.single };
  const turn = session.begin(job, signal, policy);
  t.after(() => {
    turn.close();
    studio.disconnect();
  });
  const initial = await turn.context();
  const run = () =>
    work({
      task,
      session: turn,
      signal,
      policy,
      models: ['first'],
      eligible: () => true,
      phase: (s) => phases.push(s),
      failed() {},
      options: (_, snapshot) => ({
        context: snapshot || initial,
        async ask(input) {
          prompts.push(input);
          if (!issued.length) return script(broken);
          changed = true;
          if (flags.disabledLater) allow = false;
          if (flags.repeat) return script(fix + ';local a=' + issued.length);
          if (issued.length === 1 && flags.early && prompts.length === 2)
            return JSON.stringify({ done: true, summary: 'Klaar' });
          if (issued.length === 1) return script(fix);
          return JSON.stringify({ done: true, summary: 'Nieuwe map met Event' });
        },
      }),
    });
  return { issued, prompts, phases, run, job };
}

test('an explicit nil fault after creating a folder is followed by a distinct verified addition, even after an early done', async (t) => {
  const c = await fixture(t, { early: true });
  const receipt = await c.run();
  assert.match(receipt, /Na regel 25 hervat/);
  assert.deepEqual(c.issued, [broken, fix]);
  assert.match(c.prompts[1], /25\|missing.Name/);
  assert.match(c.prompts[1], /ReplicatedStorage.Demo \[Folder\]/);
  assert.ok(c.phases.some((p) => p.includes('herstellen')));
  assert.equal(c.job.studio.steps.length, 1);
  assert.ok(c.job.studio.steps[0].checked);
  assert.doesNotMatch(JSON.stringify(c.job), /missing.Name|FindFirstChild|AssistantCommand/);
});
test('lost replies, explicit limits, inaccessible roots and changed place or rights stop before a second dispatch', async (t) => {
  for (const flag of [
    'timeout',
    'disabled',
    'single',
    'disabledLater',
    'switched',
    'changed',
    'partial',
  ]) {
    await t.test(flag, async (t) => {
      const c = await fixture(t, { [flag]: true });
      await assert.rejects(c.run(), /timeout|regel 25|veranderd|vastgesteld/);
      assert.deepEqual(c.issued, [broken]);
    });
  }
});
test('recovery cannot claim success when a new path is absent, and cannot spin forever', async (t) => {
  const unchanged = await fixture(t, { noChange: true });
  await assert.rejects(unchanged.run(), /niet bevestigd/);
  assert.equal(unchanged.job.studio.steps[0].checked, false);
  const repeated = await fixture(t, { repeat: true });
  await assert.rejects(repeated.run(), /regel 1/);
  assert.equal(repeated.issued.length, 3);
});
test('a continuation cannot replay the failed script, accept empty work, delete objects or replace scripts', () => {
  const state = { commands: [fix], entries: ['ReplicatedStorage.Demo [Folder]'] };
  for (const code of [
    fix + '; -- try again',
    'return true',
    fix + '; x:Destroy()',
    fix + '; x.Parent=nil',
  ])
    assert.throws(() => checkAction(state, 'execute_luau', { code }));
  const fresh = {
    edits: [{ old_string: '', new_string: 'return 1' }],
    file_path: 'ReplicatedStorage.Other',
    className: 'ModuleScript',
  };
  assert.doesNotThrow(() => checkAction(state, 'multi_edit', fresh));
  assert.throws(() =>
    checkAction(state, 'multi_edit', { ...fresh, file_path: 'game.ReplicatedStorage.Demo' }),
  );
  assert.throws(() =>
    checkAction(state, 'multi_edit', {
      ...fresh,
      edits: [{ old_string: 'return 1', new_string: 'return 2' }],
    }),
  );
});
