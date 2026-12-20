const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { randomUUID } = require('node:crypto');
const { reader, safeguard, rehearse } = require('../src/core/desktop-transfer.cjs');
function folder(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-transfer-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}
test('Browseroverdracht bewaart een concept en bijlage tot ontvangst is bevestigd', async (t) => {
  const dir = folder(t),
    r = reader(dir),
    owner = randomUUID();
  const req = require('node:stream').Readable.from([Buffer.from('abc')]);
  req.headers = { 'content-length': '3' };
  const id = await r.upload(req);
  const data = {
    id: randomUUID(),
    local: [['universe.chatDock', 'closed']],
    session: [['universe-draft-' + owner, 'nog niet versturen </script>']],
    files: [{ owner, id, name: 'doc.txt', size: 3, type: 'text/plain' }],
  };
  r.save(data);
  r.save(data);
  assert.deepEqual(reader(dir).load(), data);
  assert.equal(r.bytes(id).toString(), 'abc');
  assert.throws(() => r.finish(randomUUID()));
  assert.throws(() => r.save({ ...data, id: randomUUID() }));
  r.finish(data.id);
  assert.equal(r.load(), null);
  assert.throws(() => r.bytes(id));
  assert.throws(() => r.save({ ...data, local: [['password', 'x']] }));
  assert.throws(() => r.save({ ...data, session: [['voiceOk', '1']] }));
});
test('Een volgende start laat de eerste back-up intact en bewaart de leerrondes zonder Codex', (t) => {
  const dir = folder(t),
    name = 'learning-queue.json',
    file = path.join(dir, name);
  const data = JSON.stringify([{ withoutCodex: true }]);
  fs.writeFileSync(file, data);
  fs.writeFileSync(path.join(dir, 'gemini.dpapi'), 'fixture');
  safeguard(dir);
  assert.equal(fs.readFileSync(file, 'utf8'), data);
  fs.writeFileSync(file, '[]');
  safeguard(dir);
  assert.equal(fs.readFileSync(path.join(dir, 'desktop-backup-v1', name), 'utf8'), data);
  assert.equal(fs.readFileSync(file, 'utf8'), '[]');
});
test('Proefkopie leest alleen kennis en geschiedenis, zonder actieve leerrondes, sleutels of opdrachten te starten', (t) => {
  const dir = folder(t),
    dest = path.join(dir, 'copy');
  for (const n of [
    'missions.json',
    'missions-v2.json',
    'learning-session.json',
    'learning-queue.json',
    'gemini.dpapi',
  ])
    fs.writeFileSync(path.join(dir, n), '[]');
  const proof = path.join(dir, 'self-work', randomUUID(), 'tests');
  fs.mkdirSync(proof, { recursive: true });
  fs.writeFileSync(path.join(proof, 'self-1-2.test.cjs'), 'throw Error()');
  rehearse(dir, dest);
  assert.deepEqual(fs.readdirSync(dest).sort(), ['missions-v2.json', 'missions.json', 'self-work']);
  assert.equal(
    fs.readFileSync(path.join(dest, path.relative(dir, proof), 'self-1-2.test.cjs'), 'utf8'),
    'throw Error()',
  );
});
