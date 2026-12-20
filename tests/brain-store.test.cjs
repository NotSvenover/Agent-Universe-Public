const assert = require('node:assert/strict'),
  test = require('node:test'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const db = require('../src/memory/brain-store.cjs');
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brain-store-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test('Transacties weigeren gelijktijdige verouderde schrijvers en behouden ongewijzigde indexitems', (t) => {
  const dir = setup(t),
    one = db.create(dir),
    other = db.create(dir),
    state = one.load(),
    old = other.load();
  one.commit(state);
  assert.deepEqual(one.load(), state);
  assert.deepEqual(one.load(), state);
  const dbLock = new (require('node:sqlite').DatabaseSync)(
    path.join(dir, 'brain-memory.json.index.sqlite'),
  );
  try {
    dbLock.exec('BEGIN IMMEDIATE');
    assert.throws(() => one.commit(state), /locked/);
  } finally {
    dbLock.close();
  }
  one.commit(state);
  assert.throws(() => other.commit(old), /elders/);
  const ix = db.index(),
    a = { key: 'a', text: 'a' },
    b = { key: 'b', text: 'b' };
  ix.sync({ facts: [a, b] });
  ix.sync({ facts: [{ ...a }, { ...b, text: 'new' }] });
  assert.equal(ix.entries.get('a'), a);
  assert.equal(ix.entries.get('b').text, 'new');
});
test('Beschadigde opslag herstelt een gecontroleerde kopie en bewaart maximaal drie nieuwe snapshots', (t) => {
  const dir = setup(t),
    store = db.create(dir),
    s = store.load();
  for (let i = 0; i < 5; i++) store.commit(s);
  assert.equal(fs.readdirSync(path.join(dir, 'backups')).length, 3);
  fs.writeFileSync(path.join(dir, 'brain-memory.json'), '{"schema":1,"data":null}');
  assert.deepEqual(db.create(dir).load(), s);
});
test('Oud geheugen migreert bij schrijven, toekomstige versies blijven intact en zoeken vernieuwt per batch', (t) => {
  const dir = setup(t),
    f = path.join(dir, 'brain-memory.json'),
    old = db.create(dir).load();
  fs.writeFileSync(f, JSON.stringify(old));
  const x = db.create(dir);
  x.commit(x.load());
  assert.deepEqual(db.create(dir).load(), old);
  fs.writeFileSync(f, '{"schema":9}');
  assert.throws(() => db.create(dir).load(), /versie/);
  const ix = db.index(),
    data = { facts: [] };
  let calls = 0;
  const find = (r) => [r.length, ++calls];
  ix.search(data, 'x', find);
  assert.deepEqual(ix.search(data, 'x', find), [0, 1]);
  assert.deepEqual(ix.search({ facts: [{ key: 'a' }] }, 'x', find), [1, 2]);
});

test('De index herstelt na een afgebroken transactie en wijzigt alleen gewijzigde rijen', (t) => {
  const dir = setup(t),
    file = path.join(dir, 'brain-memory.json.index.sqlite');
  const { DatabaseSync } = require('node:sqlite'),
    store = db.create(dir),
    state = store.load();
  state.notes = [
    { key: 'a', text: 'one' },
    { key: 'b', text: 'two' },
  ];
  store.commit(state);
  const entries = () => {
    const sql = new DatabaseSync(file);
    try {
      return sql.prepare('SELECT rowid,id,digest FROM records ORDER BY id').all();
    } finally {
      sql.close();
    }
  };
  const [one, two] = entries();
  state.notes[1].text = 'changed';
  state.notes.push({ key: 'c', text: 'new' });
  store.commit(state);
  assert.deepEqual(entries()[0], one);
  assert.notEqual(entries()[1].digest, two.digest);
  state.notes.splice(1, 1);
  const original = DatabaseSync.prototype.exec;
  const fail = t.mock.method(DatabaseSync.prototype, 'exec', function (query) {
    if (query === 'COMMIT') throw Error('interrupted');
    return original.call(this, query);
  });
  try {
    store.commit(state);
  } finally {
    fail.mock.restore();
  }
  const fresh = db.create(dir);
  assert.deepEqual(fresh.load(), state);
  fresh.commit(state);
  assert.deepEqual(
    entries().map((x) => x.id),
    ['a', 'c'],
  );
  assert.deepEqual(entries()[0], one);
});
