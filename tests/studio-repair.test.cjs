const test = require('node:test');
const assert = require('node:assert/strict');
const { readSource, prompt, plan } = require('../src/ai/studio-repair.cjs');
const scripts = [
  {
    path: 'StarterPlayer.StarterPlayerScripts.Menu',
    text: 'local value = 0\nlocal enabled = false\nreturn value\n',
  },
];
const patch = (...edits) => JSON.stringify({ patches: [{ file: 1, edits }] });
const line = { from: 1, to: 1, text: 'local value = 10' };

test('read back complete scripts, keeping tabs, line endings and blank lines', () => {
  assert.equal(
    readSource('     1→local x = 1\r\n     2→\treturn x\r\n     3→'),
    'local x = 1\n\treturn x\n',
  );
  for (const bad of ['', 'not found', '1→A\n3→C', '1→A\n...', '1→' + 'x'.repeat(30000)])
    assert.throws(() => readSource(bad));
});
test('repairs refer to immutable pre-edit line numbers and a full original precondition', () => {
  const raw = patch(
    { ...line, text: 'local value = 10\nlocal label = "A"' },
    { from: 3, to: 3, text: 'return label' },
  );
  const [fixed] = plan(raw, scripts);
  assert.equal(
    fixed.after,
    'local value = 10\nlocal label = "A"\nlocal enabled = false\nreturn label\n',
  );
  assert.equal(fixed.args.file_path, scripts[0].path);
  assert.deepEqual(fixed.args.edits, [{ old_string: scripts[0].text, new_string: fixed.after }]);
  assert.match(
    prompt({ task: 'Fix UI', checks: [], scripts, report: [{ name: 'Menu', pass: false }] }),
    /3\|return value/,
  );
});
test('invalid file numbers, changed scope and untrusted model fields cannot dispatch', () => {
  const obj = JSON.parse(patch(line)).patches[0];
  for (const row of [
    { ...obj, file: 0 },
    { ...obj, file: 2 },
    { ...obj, path: 'Other' },
    { ...obj, tool: 'execute_luau' },
    { ...obj, tests: [] },
    { ...obj, edits: [] },
  ])
    assert.throws(() => plan(JSON.stringify({ patches: [row] }), scripts));
  for (const value of [
    '{}',
    'ok',
    JSON.stringify({ patches: [obj, obj] }),
    patch(line, line),
    patch({ ...line, to: 200 }),
  ])
    assert.throws(() => plan(value, scripts));
});
test('rejects no-ops, fake results, external actions, empty scripts and changes too large to verify', () => {
  for (const text of [
    'local value = 0',
    'game:Shutdown()',
    'local a = game:GetService("DataStoreService")',
    'if rs:IsStudio() then return end',
    'game:HttpGet("a")',
    '1|bad',
    'A'.repeat(29000),
  ])
    assert.throws(() => plan(patch({ ...line, text }), scripts));
  assert.throws(() => plan(patch({ from: 1, to: 3, text: '' }), scripts));
});

test('a compiler error anywhere rejects the entire repair before a script is touched', () => {
  const broken = { path: 'ServerScriptService.Demo', text: 'return (' };
  const parser = (text) => (text.includes('(') ? ['line 1: expression expected'] : []);
  assert.throws(() => plan(patch(line), [...scripts, broken], parser), /File 2 line 1/);
  assert.throws(() => plan(patch({ ...line, text: 'return (' }), scripts, parser), /File 1 line 1/);
  const messages = require('../src/projects/studio-luau.cjs').messages;
  assert.deepEqual(messages('input.luau(6,1): SyntaxError: Expected end\nother text'), [
    'line 6, column 1: Expected end',
  ]);
});

test('small models see the original numbers of relevant lines in a long script and cannot replace hidden lines', () => {
  const text =
    Array.from({ length: 950 }, (_, i) => '-- example comment ' + (i + 1)).join('\n') +
    '\nreturn false';
  const files = [{ path: 'ServerScriptService.Demo', text }];
  const visible = new Map();
  const compact = prompt({
    task: 'Controleer regel 446 en 810.',
    checks: [],
    scripts: files,
    report: [{ name: 'Menu', pass: false }],
    compact: true,
    visible,
  });
  assert.ok(compact.length <= 11500);
  assert.match(compact, /446\|-- example comment 446/);
  assert.match(compact, /810\|-- example comment 810/);
  assert.doesNotMatch(compact, /730\|/);
  const edit = { from: 446, to: 446, text: '-- correction' };
  const [change] = plan(patch(edit), files, () => [], visible);
  assert.equal(change.after.split('\n')[445], edit.text);
  assert.throws(
    () => plan(patch({ ...edit, from: 730, to: 730 }), files, () => [], visible),
    /Missing line/,
  );
  assert.throws(() => plan(patch({ ...edit, to: 810 }), files, () => [], visible), /Missing line/);
  assert.throws(() => plan(patch(edit), files, () => [], new Map()), /Missing line/);
});
test('a compact compiler hint picks the error neighbourhood before matches from the game', () => {
  const text = Array.from({ length: 650 }, () => '-- check loading button').join('\n');
  const focus = require('../src/ai/studio-context.cjs').focus;
  const scripts = Array.from({ length: 6 }, (_, i) => ({
    path: 'ServerScriptService.' + 'A'.repeat(185) + i,
    text,
  }));
  const short = focus(
    scripts,
    'Fix loading button. ' + 'a'.repeat(5000),
    [{ name: 'button', pass: false, why: 'y'.repeat(1600) }],
    [{ name: 'button', details: 'b'.repeat(1100) }],
    'x'.repeat(800),
    () => ['line 360, column 2: ' + 'e'.repeat(250)],
  );
  assert.ok(short.length <= 11500);
  assert.equal(short.match(/\n360\|/g).length, 6);
  assert.match(short, /359\|/);
  assert.match(short, /361\|/);
});

test('Dutch and English line ranges cover the whole named block without renumbering', () => {
  const text = Array.from({ length: 710 }, (_, i) => '-- ' + i).join('\n');
  for (const task of [
    'regel 433 tot en met 442',
    'regels 433 t/m 442',
    'lines 433-442',
    'lines 433 through 442',
  ]) {
    const visible = new Map();
    prompt({
      task,
      compact: true,
      visible,
      scripts: [{ path: 'ServerScriptService.Demo', text }],
      checks: [],
      report: [],
    });
    for (let n = 433; n <= 442; n++) assert.ok(visible.get(1).has(n), task + ' at ' + n);
  }
});
