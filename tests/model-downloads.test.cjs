const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const crypto = require('node:crypto');
const { setTimeout: wait } = require('node:timers/promises');
const { create, manifest } = require('../src/ai/model-downloads.cjs');

function setup(t, content = 'GGUFok', get) {
  const base = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'universe-gguf-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const file = path.join(base, 'providers', 'models', 'qwen.gguf');
  let calls = 0;
  const model = {
    ...manifest[0],
    size: 6,
    hash: crypto.createHash('sha256').update('GGUFok').digest('hex'),
  };
  const api = create({
    base,
    list: [model],
    get:
      get ||
      async function (url) {
        calls++;
        return { url, status: 200, body: new Response(content).body };
      },
  });
  return { api, file, count: () => calls };
}
async function done(api) {
  for (let i = 0; i < 200 && api.status().busy; i++) await wait(10);
  assert.equal(api.status().busy, false);
  return api.status();
}
test('De zes bestandsnamen sluiten aan bij de lokale uitvoerder', () => {
  assert.deepEqual(
    manifest.map((m) => m.key).sort(),
    Object.values(require('../src/ai/local-ai.cjs').files).sort(),
  );
  for (const m of manifest) {
    assert.match(m.hash, /^[a-f0-9]{64}$/);
    assert.match(m.rev, /^[a-f0-9]{40}$/);
  }
});
test('Een gecontroleerd bestand wordt eenmalig opgehaald', async (t) => {
  const { api, file, count } = setup(t);
  assert.equal(count(), 0);
  api.start();
  assert.throws(() => api.start());
  assert.equal((await done(api)).ok, true);
  api.start();
  assert.equal((await done(api)).ok, true);
  assert.equal(count(), 1);
  assert.equal(fs.readFileSync(file, 'utf8'), 'GGUFok');
  fs.writeFileSync(file, 'GGUF!!');
  api.start();
  assert.equal((await done(api)).ok, false);
  assert.equal(fs.readFileSync(file, 'utf8'), 'GGUF!!');
});
test('Een foutieve download blijft buiten de modellenlijst', async (t) => {
  for (const text of ['GGUF!!', 'GGUF', 'GGUF1234']) {
    const { api, file } = setup(t, text);
    api.start();
    assert.equal((await done(api)).ok, false);
    assert.deepEqual(fs.readdirSync(path.dirname(file)), []);
  }
});
test('Stoppen bewaart eerder afgeronde modellen en wist deze tussenstap', async (t) => {
  const { api, file } = setup(t, '', async function (url, { signal }) {
    signal.throwIfAborted();
    return {
      url,
      status: 200,
      body: new ReadableStream({
        start(c) {
          c.enqueue(Buffer.from('GG'));
        },
      }),
    };
  });
  api.start();
  await wait(15);
  api.cancel();
  assert.equal((await done(api)).ok, false);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), []);
});
