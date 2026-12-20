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
