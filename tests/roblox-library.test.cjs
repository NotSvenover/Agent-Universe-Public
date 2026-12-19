const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const memory = require('../src/memory/memory.cjs');
const fixture = (t, override = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-book-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const stamp = Date.now() - 400;
  const row = {
    agent: 'Gegevensbeheer',
    path: 'LihFolk Vault V2/04 Data/Storage.md',
    part: '',
    title: 'DataStore Fundamentals',
    topic: 'Spelersgegevens opslaan',
    facts: [
      'DataStoreService bewaart voortgang over meerdere sessies.',
      'Zorg dat mislukte leesacties de bestaande spelgegevens nooit overschrijven.',
    ],
    tags: ['currency', 'inventory'],
    ...override,
  };
  const other = {
    ...row,
    agent: 'Designer',
    title: 'Arm IK basics',
    path: 'LihFolk Vault V2/Animation/Arm.md',
    topic: 'Animaties',
    facts: ['Arm IK targets change with the camera.'],
    tags: ['IK'],
  };
  fs.writeFileSync(
    path.join(dir, 'roblox-vault.json'),
    JSON.stringify({ version: 1, revision: 'a'.repeat(40), at: stamp, entries: [row, row, other] }),
  );
  const jobs = ['Losse chat', 'Mijn Roblox spel'].map((title, i) => ({
    id: 'j' + i,
    empty: true,
    state: 'Klaar',
    created: stamp,
    team: [],
    title,
    task: '',
  }));
  const store = memory.create(dir);
  const ask = (task, id = 'j0') => store.action(jobs, { id, task, memory: { action: 'preview' } });
  return { dir, store, ask, jobs };
};
test('Library lookup is local, scoped, concise and ignores unrelated questions and duplicate entries', (t) => {
  const { store, ask, jobs } = fixture(t);
  const v = store.view(jobs);
  assert.equal(v.rows.length, 2);
  assert.equal(v.libraryCount, 2);
  assert.match(
    v.rows[0].link,
    /^https:\/\/github.com\/lihfolk-cy\/v2-vault\/blob\/a{40}\/LihFolk%20Vault/,
  );
  assert.equal(ask('Hoe kan ik in Roblox geld opslaan?')[0].key, v.rows[0].key);
  assert.equal(ask('Hoe bewaar ik de voortgang?', 'j1')[0].key, v.rows[0].key);
  assert.equal(ask('Hoe maak ik in Roblox een onbekendeblabla?').length, 0);
  assert.equal(ask('Hoe kan ik een video van Clipverse opslaan?', 'j1').length, 0);
  assert.equal(ask('Hoe sla ik iets op?').length, 0);
  const turn = {
    id: 'abc',
    rootId: 'j1',
    task: 'Hoe sla ik spelersgegevens op?',
    created: Date.now(),
    team: [],
  };
  const ctx = store.recall([...jobs, turn], turn, '', true);
  assert.match(ctx, /LihFolk Vault V2/);
  assert.doesNotMatch(ctx, /Arm IK/);
  assert.equal(store.view([...jobs, turn]).links[0].from[0], v.rows[0].key);
  assert.equal(store.recall(jobs, { ...turn, canva: true }, '', false), '');
});
test('Global references can be hidden, restored and pinned, but not edited from a project', (t) => {
  const { store, ask, jobs, dir } = fixture(t);
  const key = store.view(jobs).rows[0].key;
  const change = (action, value, id = '@knowledge') =>
    store.action(jobs, { id, key, memory: { action, value } });
  assert.throws(() => change('hidden', true, 'j1'));
  assert.throws(() => change('delete', true));
  change('pinned', true);
  assert.ok(store.view(jobs).rows[0].pinned);
  change('hidden', true);
  assert.equal(ask('Roblox dataStoreService').length, 0);
  assert.ok(memory.create(dir).view(jobs).rows[0].hidden);
  change('hidden', false);
  assert.equal(ask('Roblox dataStoreService').length, 1);
  change('enable', false, 'j0');
  assert.equal(ask('Roblox dataStoreService').length, 0);
});
test('Installing the library while open invalidates the response cache and makes facts available at once', (t) => {
  const { dir, jobs } = fixture(t),
    file = path.join(dir, 'roblox-vault.json');
  const raw = fs.readFileSync(file, 'utf8');
  fs.unlinkSync(file);
  const store = memory.create(dir),
    initial = store.revision;
  const turn = {
    id: 'ask',
    rootId: 'j0',
    created: Date.now(),
    task: 'Hoe bewaar ik de voortgang van Roblox spelers met DataStoreService?',
  };
  assert.equal(store.recall(jobs, turn, '', true), '');
  fs.writeFileSync(file, raw);
  assert.ok(store.revision > initial);
  assert.match(store.recall([...jobs, turn], turn, '', true), /DataStoreService/);
  const view = store.view([...jobs, turn]);
  assert.equal(view.libraryCount, 2);
  const warm = store.view([...jobs, turn], view.libraryVersion);
  assert.equal(warm.rows.length, 0);
  assert.deepEqual(warm.libraryFlags, [[view.rows[0].key, false, false, 1]]);
  const prior = store.revision;
  fs.writeFileSync(file, raw.slice(0, 200));
  assert.ok(store.revision > prior);
  assert.match(store.view(jobs).libraryError, /vorige versie/);
  assert.equal(store.view(jobs).libraryCount, 2);
  fs.writeFileSync(
    file,
    raw.replace('voortgang over meerdere sessies', 'voortgang tussen spellen'),
  );
  assert.equal(store.view(jobs).libraryError, undefined);
  assert.equal(store.view(jobs, view.libraryVersion).rows.length, 2);
  assert.match(store.recall(jobs, turn, '', true), /tussen spellen/);
  fs.unlinkSync(file);
  assert.equal(store.recall(jobs, turn, '', true), '');
  assert.equal(store.view(jobs).libraryCount, 0);
});
test('An imported vault cannot crowd out freshly learned facts on the same subject', (t) => {
  const { dir, jobs } = fixture(t);
  const rows = ['old', 'new'].map((key, i) => ({
    key,
    type: 'Bron',
    root: '@knowledge',
    at: Date.now() - 50 + i,
    agent: 'Analist',
    model: 'Roblox',
    text: 'Voorbeeld van opgeslagen voortgang ' + key,
  }));
  const store = memory.create(dir, { rows: () => rows, match: () => ['new', 'old'] });
  const q = { id: 'j0', task: 'Hoe kan ik in Roblox geld opslaan?', memory: { action: 'preview' } };
  const first = store.action(jobs, q);
  assert.equal(first[0].key, 'new');
  assert.equal(first.length, 2);
  assert.match(first[1].text, /DataStore/);
  store.action(jobs, { id: '@knowledge', key: 'new', memory: { action: 'hidden', value: true } });
  assert.equal(store.action(jobs, q)[0].key, 'old');
});
test('Invalid paths, unsanitized fields or unknown roles disable only the optional collection', (t) => {
  for (const change of [
    { path: 'LihFolk Vault V2/../Test.md' },
    { facts: ['password: xxxxxxxxxx'] },
    { title: '<script>mock' },
    { agent: 'Unknown' },
  ]) {
    const { store, jobs } = fixture(t, change);
    assert.ok(store.view(jobs).libraryError);
    store.action(jobs, {
      id: 'j0',
      task: 'Een veilige eigen notitie.',
      memory: { action: 'add', type: 'Feit' },
    });
    assert.equal(store.view(jobs).rows.length, 1);
  }
});
