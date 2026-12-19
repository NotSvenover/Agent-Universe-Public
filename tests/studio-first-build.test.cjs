const test = require('node:test');
const assert = require('node:assert/strict');
const { scriptsIn, create } = require('../src/projects/studio-scope.cjs');
const { request } = require('../src/projects/studio-checks.cjs');

const empty = "No instances found matching type 'LuaSourceContainer'";

test('Studio empty script search is a valid starting point, not a permission or transport error', () => {
  for (const raw of [empty, '\r\n' + empty + '  ', '[]']) assert.deepEqual(scriptsIn(raw), []);
  for (const raw of [
    '',
    'null',
    'Access denied',
    "No instances found matching type 'Folder'",
    empty + ' (request failed)',
    'Note: Output limited to 100 nodes (results truncated)\n[]',
  ])
    assert.throws(() => scriptsIn(raw), /betrouwbare lijst/);
});

test('the first installed script enters the same verification scope as later builds', async () => {
  let tree = empty;
  const fullPath = 'ServerScriptService.Demo';
  const calls = [];
  const qa = create({
    task: 'Bouw de eerste versie van het spel.',
    policy: { work: true },
    enabled: true,
    request,
    guard() {},
    canTest: () => true,
    async raw(name, args) {
      calls.push(name);
      if (name === 'search_game_tree') {
        assert.equal(args.instance_type, 'LuaSourceContainer');
        return tree;
      }
      assert.equal(args.target_file, fullPath);
      return '     1→return true';
    },
  });
  await qa.track('execute_luau', { code: 's.Source = "return true"' });
  assert.equal(qa.needed(), true);
  tree = JSON.stringify([{ fullPath, className: 'Script' }]);
  assert.deepEqual(await qa.load(), [{ path: fullPath, text: 'return true' }]);
  assert.deepEqual(calls, ['search_game_tree', 'search_game_tree', 'script_read']);
});
