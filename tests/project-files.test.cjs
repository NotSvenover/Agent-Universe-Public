const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const files = require('../src/projects/project-files.cjs');
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-files-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'source'),
    id = 'project';
  fs.mkdirSync(root);
  const apply = (...changes) => files.apply({ root, dir, id, files: changes });
  return { root, dir, apply };
}
test('Creates nested sources, reads for review, checks hashes and backs up prior content', (t) => {
  const { root, dir, apply } = fixture(t),
    name = 'Spel 1/scripts/player.gd';
  apply({ name, text: 'var score = 1', hash: null });
  const input = files.read(root, name);
  assert.equal(input.text, 'var score = 1');
  assert.equal(files.list(root)[0].name, name);
  const snapshot = files.select(root, 'Verander score in player.gd', [], true);
  const update = files.unpack(
    JSON.stringify({ files: [{ path: name, find: 'score = 1', replace: 'score = 2' }] }),
    snapshot,
  );
  assert.ok(apply(...update).backup);
  assert.equal(files.read(root, name).text, 'var score = 2');
  assert.throws(() => apply(...update));
  const backup = path.join(dir, 'local-backups/project');
  assert.equal(
    fs.readFileSync(path.join(backup, fs.readdirSync(backup)[0], name), 'utf8'),
    'var score = 1',
  );
});
test('Unsafe paths, keys, binary content and partial edits are rejected', (t) => {
  const { root, apply } = fixture(t);
  for (const name of [
    '../other.txt',
    'src/../../x.js',
    'c:\\path\\x.txt',
    'x.js:private',
    'node_modules/a.js',
    '.. /src/a.js',
    '.git/msg.txt',
    'NUL.js',
    'a/credentials.json',
    'auth.json',
    'settings.exe',
    'src/CON.txt',
    'a//t.js',
    'data/a.js',
  ])
    assert.throws(() => apply({ name, text: 'text', hash: null }), name);
  assert.throws(() =>
    apply({ name: 'a.txt', text: 'a', hash: null }, { name: 'b.json', text: '{', hash: null }),
  );
  assert.equal(files.read(root, 'a.txt'), null);
  assert.throws(() => apply({ name: 'a.js', text: 'var a=;', hash: null }));
  assert.throws(() => apply({ name: 'a.txt', text: 'binary\x00', hash: null }));
  assert.throws(() =>
    apply({ name: 'a.json', text: '{"password":"somethingprivate"}', hash: null }),
  );
});
test('A link cannot expose files outside the selected folder', (t) => {
  const { root, dir, apply } = fixture(t);
  const other = path.join(dir, 'other');
  fs.mkdirSync(other);
  fs.writeFileSync(path.join(other, 'old.txt'), 'old');
  fs.symlinkSync(other, path.join(root, 'linked'), 'junction');
  assert.throws(() => apply({ name: 'linked/new.txt', text: 'new', hash: null }));
  assert.throws(() => files.read(root, 'linked/old.txt'));
  assert.deepEqual(files.list(root), []);
  fs.linkSync(path.join(other, 'old.txt'), path.join(root, 'bad.txt'));
  assert.throws(() => files.read(root, 'bad.txt'));
});
test('Read-only, outstanding jobs and removed folder grants are checked server side', (t) => {
  const { root, dir } = fixture(t),
    id = '1'.repeat(36),
    running = new Map();
  const prefs = { access: 'read' },
    app = files.create({
      base: dir,
      dir,
      allJobs: () => [{ id, project: root }],
      chat: { rootId: (t) => t.id, validate() {} },
      running,
      prefs: { read: () => prefs },
    });
  const action = (key, items) => app.action({ id, key, items });
  const file = { name: 'test.lua', text: 'print("test")', hash: null };
  assert.throws(() => action('save', file));
  prefs.access = 'always';
  running.set(id, true);
  assert.throws(() => action('save', file));
  running.clear();
  assert.deepEqual(action('save', file).changed, ['test.lua']);
  assert.throws(() => app.pathFor(id, 'invalid'));
  assert.throws(() => action('connect', { path: os.homedir() }));
});
