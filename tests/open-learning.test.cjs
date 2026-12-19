const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { address, describe } = require('../src/learning/open-learning.cjs');
test('Live launcher selects the owner and only reads the status of the expected local round', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'learning-link-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const name = 'learning-example',
    child = path.join(dir, name);
  fs.mkdirSync(child);
  const save = (root, file, data) => fs.writeFileSync(path.join(root, file), JSON.stringify(data));
  const session = require('../src/learning/learning-session.cjs').create(child, Date.now),
    round = session.make(60, true, true, true);
  const url = 'http://127.0.0.1:12345/' + require('node:crypto').randomUUID();
  const request = async (u, opts) => {
    assert.equal(u, url + '/action');
    assert.equal(opts.redirect, 'error');
    assert.deepEqual(JSON.parse(opts.body), { op: 'learning', key: 'status' });
    return { ok: true, json: async () => ({ phase: 'Live', id: round.id, running: true }) };
  };
  save(dir, 'universe-instance.json', { pid: process.pid, url });
  assert.equal(await address(dir, request), url + '#verbeteren');
  save(dir, 'learning-transfer.json', { name, id: round.id });
  session.persist(round, { checked: 0, added: 0, failed: 0 });
  save(child, 'universe-instance.json', { pid: process.pid, url });
  assert.equal(await address(dir, request), url + '#live-verbeteren');
  const primary = async () => ({
    ok: true,
    json: async () => ({ phase: 'Live', id: round.id, running: true, external: true }),
  });
  assert.equal(await address(dir, primary), url + '#verbeteren');
  const state = { ...round, external: true, running: true, phase: 'Live', added: 9 };
  const report = async () => ({
    ok: true,
    json: async () => ({
      ...state,
      active: ['Tester · Lokaal'],
      phase: 'Bronnen lezen en beoordelen',
      added: 10,
      url,
      codexOnce: true,
    }),
  });
  const detail = await describe(dir, state, report);
  assert.deepEqual(detail.active, ['Tester · Lokaal']);
  assert.equal(detail.phase, 'Bronnen lezen en beoordelen');
  assert.equal(detail.added, 9);
  assert.equal(detail.url, undefined);
  assert.equal(detail.codexOnce, undefined);
  assert.equal(
    await describe(dir, { ...state, id: 'invalid' }, report).then((x) => x.phase),
    'Live',
  );
  save(child, 'universe-instance.json', { pid: process.pid, url: 'https://example.com' });
  await assert.rejects(address(dir, request));
});
