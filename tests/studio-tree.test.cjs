const test = require('node:test');
const assert = require('node:assert/strict');
const { inspect, decode, delta } = require('../src/projects/studio-tree.cjs');
const reader =
  (children = {}, note = '') =>
  async ({ path }) =>
    note +
    JSON.stringify([
      { fullPath: path, className: path },
      ...(children[path] || []).map((name) => ({
        fullPath: path + '.' + name,
        className: 'Folder',
      })),
    ]);
test('real game folders stay visible ahead of a large map', async () => {
  const state = await inspect(
    reader({
      Workspace: Array.from({ length: 96 }, (_, i) => 'Floor' + i),
      ReplicatedStorage: ['Demo', 'Demo.Remotes'],
      StarterPlayer: ['StarterPlayerScripts'],
    }),
  );
  assert.ok(state.complete);
  assert.match(state.text.slice(0, 190), /ReplicatedStorage.Demo.Remotes/);
  assert.equal(state.entries.length, 99);
  assert.ok(state.text.length <= 8000);
});
test('a command may have created exactly one copy, never infer deletions or incomplete trees', async () => {
  const base = await inspect(reader());
  const added = await inspect(reader({ ReplicatedStorage: ['New'] }));
  assert.deepEqual(delta(base, added), ['ReplicatedStorage.New [Folder]']);
  assert.equal(delta(added, base), undefined);
  assert.equal(delta(base, await inspect(reader({ Workspace: ['X', 'X'] }))), undefined);
  assert.equal(delta(base, await inspect(reader({ Workspace: ['a.b.c.d.e.f.g.h'] }))), undefined);
  assert.equal(
    delta(added, { ...added, entries: [...added.entries, 'ReplicatedStorage.New [Model]'] }),
    undefined,
  );
  const partial = await inspect(
    reader({}, 'Note: Output limited to 90 nodes (results truncated)\n\n'),
  );
  assert.equal(partial.complete, false);
  assert.equal(delta(partial, base), undefined);
  assert.equal(await inspect(async () => '<bad>'), undefined);
  for (const raw of [
    '[]',
    '[{"fullPath":"Other","className":"Folder"}]',
    '[{"fullPath":"Workspace.Thing\\nOther","className":"Folder"}]',
  ])
    assert.equal(decode(raw, 'Workspace'), undefined);
});
