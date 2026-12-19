const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const transfer = require('../src/learning/learning-transfer.cjs'),
  learning = require('../src/learning/learning.cjs');
const save = (dir, file, value) => fs.writeFileSync(path.join(dir, file), JSON.stringify(value));
const read = (dir, file) => JSON.parse(fs.readFileSync(path.join(dir, file)));
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'learning-transfer-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const name = 'learning-test',
    child = path.join(dir, name);
  fs.mkdirSync(child);
  const now = Date.now() - 10000;
  const facts = learning.catalog
    .slice(0, 2)
    .map((s, i) => ({
      key: s.key,
      text: 'A complete example of a reusable finding ' + i,
      at: now + i,
    }));
  const data = { facts: facts.slice(0, 1), rules: [], seen: {}, turn: 0 };
  const usage = { rows: { local: { calls: 2 } } };
  for (const [file, value] of [
    ['learning.json', data],
    ['agent-usage.json', usage],
  ]) {
    save(dir, file, value);
    save(child, file + '.initial', value);
  }
  save(child, 'learning.json', { ...data, facts });
  save(child, 'agent-usage.json', { rows: { local: { calls: 4 } } });
  const session = require('../src/learning/learning-session.cjs').create(child, () => now);
  const round = session.make(1, true, false, true);
  const finish = (reason = 'timeout') =>
    session.persist(round, { checked: 1, added: 1, failed: 0, attempts: { local: 2 } }, reason);
  finish('active');
  transfer.prepare(dir, name, round.id);
  return { dir, child, finish, round };
}
test('A separate round stays independent until complete and imports once with undo', (t) => {
  const { dir, finish, round } = fixture(t);
  assert.equal(transfer.restore(dir), 'active');
  assert.equal(learning.create(dir).state().total, 1);
  finish();
  assert.equal(transfer.restore(dir), 'imported');
  const app = learning.create(dir);
  app.resume();
  assert.equal(app.state().id, round.id);
  assert.equal(app.state().total, 2);
  assert.equal(app.state().withoutCodex, true);
  assert.equal(app.busy(), false);
  assert.equal(read(dir, 'agent-usage.json').rows.local.calls, 4);
  assert.equal(transfer.restore(dir), undefined);
  assert.equal(app.action({ key: 'undo' }).total, 1);
  assert.equal(transfer.restore(dir), undefined);
});
test('An interrupted import can restart without double counting. New account usage survives.', (t) => {
  const { dir, child, finish } = fixture(t);
  finish('finished');
  save(dir, 'learning.json', read(child, 'learning.json'));
  save(dir, 'agent-usage.json', { rows: { local: { calls: 9 } } });
  assert.equal(transfer.restore(dir), 'kept-local-usage');
  assert.equal(learning.create(dir).state().total, 2);
  assert.equal(read(dir, 'agent-usage.json').rows.local.calls, 9);
});
test('A changed primary library is never overwritten by a separate profile', (t) => {
  const { dir, finish } = fixture(t);
  finish();
  const edited = { ...read(dir, 'learning.json'), turn: 7 };
  save(dir, 'learning.json', edited);
  assert.throws(() => transfer.restore(dir), /Andere lokale/);
  assert.deepEqual(read(dir, 'learning.json'), edited);
  assert.equal(read(dir, 'agent-usage.json').rows.local.calls, 2);
});
test('Reject paths outside the profile, damaged files and mismatched rounds', (t) => {
  const { dir, child, finish, round } = fixture(t);
  finish();
  save(child, 'learning.json', { facts: [] });
  assert.throws(() => transfer.restore(dir), /Onvolledige/);
  save(dir, 'learning-transfer.json', { name: 'learning-../other', id: round.id });
  assert.throws(() => transfer.restore(dir), /rondemap/);
  save(dir, 'learning-transfer.json', { name: 'learning-test', id: 'other' });
  assert.throws(() => transfer.restore(dir), /bronronde/);
  assert.equal(learning.create(dir).state().total, 1);
});

test('A remote checkpoint reaches the brain and chat before completion and is adopted once', (t) => {
  const { dir, child, round } = fixture(t);
  let revisions = 0,
    reloads = 0;
  const live = transfer.create(dir, { changed: () => revisions++, reloadUsage: () => reloads++ });
  const atlas = require('../src/memory/memory.cjs').create(dir, live);
  const original = read(dir, 'learning.json');
  live.sync();
  live.sync();
  assert.equal(revisions, 1);
  assert.equal(live.busy(), true);
  assert.equal(live.state().external, true);
  assert.equal(live.state().withoutCodex, true);
  assert.equal(atlas.view([]).rows.length, 2);
  assert.throws(() => live.action({ key: 'start', limit: 1 }), /Beheer/);
  assert.throws(() => live.action({ key: 'stop' }), /Beheer/);
  const page = learning.catalog[2],
    db = read(child, 'learning.json');
  db.facts.push({
    key: page.key,
    text: 'This new piece of documentation is immediately available.',
    at: Date.now() - 10,
  });
  db.rules.push(page.key);
  save(child, 'learning.json', db);
  live.sync();
  assert.equal(atlas.view([]).rows.length, 2);
  const publish = (reason) =>
    require('../src/learning/learning-session.cjs')
      .create(child, Date.now)
      .persist(round, { checked: 2, added: 2, failed: 0, attempts: { local: 2 } }, reason);
  publish('active');
  live.sync();
  assert.equal(live.state().added, 2);
  assert.equal(atlas.view([]).rows.length, 3);
  const root = { id: 'a', empty: true, created: Date.now(), team: [] };
  const recalled = atlas.action([root], {
    id: 'a',
    task: page.term,
    memory: { action: 'preview' },
  });
  assert.ok(recalled.some((r) => r.key === page.key));
  assert.deepEqual(read(dir, 'learning.json'), original);
  publish('timeout');
  live.sync();
  live.sync();
  assert.equal(reloads, 1);
  assert.equal(live.busy(), false);
  assert.equal(live.state().id, round.id);
  assert.equal(live.state().withoutCodex, true);
  assert.equal(live.state().total, 3);
  assert.equal(learning.create(dir).state().total, 3);
  assert.equal(live.action({ key: 'undo' }).total, 1);
});
test('A changed primary library does not get replaced, even on a live request', (t) => {
  const { dir, finish } = fixture(t),
    app = transfer.create(dir);
  const edited = { ...read(dir, 'learning.json'), turn: 9 };
  save(dir, 'learning.json', edited);
  app.sync();
  assert.ok(app.state().transferWarning);
  finish();
  app.sync();
  assert.deepEqual(read(dir, 'learning.json'), edited);
  assert.equal(app.state().total, 1);
});
