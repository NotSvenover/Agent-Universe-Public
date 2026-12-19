const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const free = require('../src/ai/free-router.cjs');
const entry = (id = 'example/text:free', usd = '0') => ({
  id,
  architecture: { input_modalities: ['text'], output_modalities: ['text'] },
  pricing: { prompt: '0', completion: usd },
});
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'free-models-')),
    secret = 'sk-or-' + 'z'.repeat(30);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const data = [entry(), entry('x-ai/grok-sample', '0.01')],
    records = [];
  let key = '',
    tokens = 0;
  const vault = { read: () => key, write: (_, v) => (key = v) };
  const call = async (url, p) => {
    assert.equal(p.redirect, 'error');
    if (url.endsWith('/models')) {
      assert.ok(!p.headers);
      return { ok: true, json: async () => ({ data }) };
    }
    assert.equal(p.headers.Authorization, 'Bearer ' + secret);
    if (url.endsWith('/key')) return { ok: true, json: async () => ({ data: {} }) };
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    records.push(JSON.parse(p.body));
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'groen' } }],
        usage: { total_tokens: 12, cost: 0 },
      }),
    };
  };
  const router = free.create(dir, vault, { tokens: (_, amount) => (tokens += amount) }, call);
  return { router, data, records, secret, available: () => tokens };
}
test('Alleen gratis tekstmodellen met gecontroleerde tarieven, ook als Grok later gratis wordt', async (t) => {
  const { router, data } = fixture(t);
  data.push(
    entry('x-ai/grok-pro:free', '0.00001'),
    entry('x-ai/grok-build'),
    entry('example/guard:free'),
    entry('org/chat:free', undefined),
  );
  data.push({ ...entry('example/invalid:free'), pricing: { prompt: null, completion: 0 } });
  data.push({
    ...entry('example/paid:free'),
    pricing: { prompt: 0, completion: 0, request: '0.3' },
  });
  assert.deepEqual(free.shortlist(data), ['example/text:free', 'org/chat:free']);
  assert.equal((await router.status(true)).grok, false);
  data.push(entry('x-ai/grok-sample:free'));
  assert.equal((await router.status(true)).grok, true);
  assert.equal((await router.status()).models.length, 0);
});
test('Gegevens delen vraagt toestemming. Elke aanvraag houdt een prijsplafond van nul', async (t) => {
  const { router, data, records, secret, available } = fixture(t);
  await assert.rejects(router.configure(secret, false));
  await router.configure(secret, true);
  const { models } = await router.status();
  assert.equal(models.length, 1);
  await assert.rejects(
    router.generate(free.prefix + 'x-ai/grok-sample', 'Vraag', new AbortController().signal),
  );
  assert.equal(records.length, 0);
  assert.equal(await router.generate(models[0], 'Vraag', new AbortController().signal), 'groen');
  assert.deepEqual(records[0].provider.max_price, { prompt: 0, completion: 0, request: 0 });
  assert.equal(records[0].provider.data_collection, 'deny');
  assert.equal(records[0].model, 'example/text:free');
  assert.equal(available(), 12);
  data[0].pricing.prompt = '0.001';
  await router.status(true);
  await assert.rejects(router.generate(models[0], 'Vraag', new AbortController().signal));
  await router.configure('');
  assert.equal((await router.status()).connected, false);
  assert.equal(records.length, 1);
});
test('Geen 21e verzoek in dezelfde minuut, ook bij gelijktijdige vragen', async (t) => {
  const { router, secret, records } = fixture(t);
  await router.configure(secret, true);
  const { models } = await router.status();
  await Promise.allSettled(
    Array.from({ length: 29 }, () =>
      router.generate(models[0], 'test', new AbortController().signal),
    ),
  );
  assert.equal(records.length, 20);
  assert.equal(router.usage().limited, true);
});
