const test = require('node:test');
const assert = require('node:assert/strict');
const { validate, edited, preview } = require('../src/projects/studio-paths.cjs');
const { propose } = require('../src/ai/studio-plan.cjs');
const file = 'ServerScriptService.Demo';
const project = { entries: [file + ' [Script]'], complete: true };
const edits = [{ old_string: 'return 1', new_string: 'return 2' }];
const fresh = [{ old_string: '', new_string: 'return 2' }];

test('file paths are rejected rather than retargeting a write, and new/existing scripts are distinct', () => {
  for (const path of [
    'ServerScriptService/Demo.lua',
    'game.ServerScriptService.Demo.luau',
    'ServerScriptService\\Demo.server.lua',
    'ServerScriptService..Demo',
  ])
    assert.throws(() => validate(path, project, edits), /objectpad/);
  assert.throws(() => validate(file, project, fresh), /bestaat al/);
  assert.throws(() => validate(file + 'Extra', project, edits), /niet in de spelstructuur/);
  assert.throws(
    () => validate('ServerScriptService.Missing.Other', project, fresh),
    /bovenliggende/,
  );
  assert.throws(
    () => validate(file, { entries: [file + ' [Script] ×2'], complete: true }, edits),
    /uniek/,
  );
  assert.doesNotThrow(() => validate('game.' + file, project, edits));
  assert.doesNotThrow(() =>
    validate(
      file + '2',
      { ...project, complete: false, completeRoots: ['ServerScriptService'] },
      fresh,
    ),
  );
  assert.throws(
    () => validate(file + '2', { ...project, complete: false }, fresh),
    /gedeeltelijke/,
  );
});

test('script edits are rehearsed on exact text before Studio gets a write', async () => {
  const read = async () => '     1→local x = 1\n     2→return 1';
  const next = await preview({ file_path: file, edits }, read);
  assert.equal(next.after, 'local x = 1\nreturn 2');
  assert.equal(
    edited('return 1\nreturn 1', [{ ...edits[0], replace_all: true }]),
    'return 2\nreturn 2',
  );
  assert.throws(() => edited('return 1\nreturn 1', edits), /uniek/);
  assert.throws(() => edited('return 3', edits), /ontbreekt/);
  assert.throws(() => edited('return 3', fresh), /nieuw script/);
});

test('a provider corrects an invalid filesystem path within the current turn without dispatch', async () => {
  const raw = (file_path) => JSON.stringify({ tool: 'multi_edit', args: { file_path, edits } });
  const prompts = [];
  const selected = await propose({
    task: 'Pas het script aan',
    context: '',
    phase() {},
    signal: new AbortController().signal,
    session: {
      tools: [
        { name: 'multi_edit', schema: { properties: { studio_id: {}, file_path: {}, edits: {} } } },
      ],
      preflight(name, args) {
        validate(args.file_path, project, args.edits);
      },
      async prepareStep(name, args) {
        await preview(args, async () => '1→return 1');
      },
      async perform() {
        assert.fail('never send this write');
      },
    },
    ask: async (p) => {
      prompts.push(p);
      return raw(prompts.length === 1 ? 'ServerScriptService/Demo.lua' : file);
    },
  });
  assert.equal(selected.args.file_path, file);
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /Gevonden script: ServerScriptService.Demo/);
});

test('a concurrent script change stops before a write and normal edits are read back completely', async (t) => {
  for (const stale of [true, false]) {
    let source = 'return 1',
      writes = 0;
    const tools = ['multi_edit', 'script_read', 'search_game_tree'].map((name) => ({
      name,
      read: name !== 'multi_edit',
      schema: { properties: { studio_id: {}, path: {} } },
    }));
    const session = require('../src/projects/studio-session.cjs').create({
      automatic: () => true,
      studio: {
        alive: () => true,
        busy: () => false,
        pin() {},
        async action({ key, items }) {
          if (key === 'connect') return { tools, studios: [{ name: 'Test', id: 'one' }] };
          const { name, args } = items;
          if (name === 'script_read') return { result: '1→' + source };
          if (name === 'search_game_tree') {
            const rows = [{ fullPath: args.path, className: args.path }];
            if (args.path === 'ServerScriptService')
              rows.push({ fullPath: file, className: 'Script' });
            return { result: JSON.stringify(rows) };
          }
          assert.equal(name, 'multi_edit');
          writes++;
          source = 'return 2';
          return { result: 'ok' };
        },
      },
    });
    const job = { id: 'j', rootId: 'chat', task: 'Pas het script aan' };
    session.attach(job, (await session.connect('chat')).lease);
    const turn = session.begin(job, new AbortController().signal, { work: true });
    t.after(() => turn.close());
    await turn.context();
    const args = { file_path: file, edits };
    turn.preflight('multi_edit', args);
    await turn.prepareStep('multi_edit', args);
    if (stale) source = 'return 3';
    const sent = turn.perform('multi_edit', args, () => {});
    if (stale) await assert.rejects(sent, /intussen veranderd/);
    else assert.equal((await sent).check, 'Hele script teruggelezen');
    assert.equal(writes, stale ? 0 : 1);
  }
});
