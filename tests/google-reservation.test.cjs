const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const google = require('../src/ai/google-models.cjs');
const telemetry = require('../src/usage/telemetry.cjs');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quota-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const open = () => telemetry(dir, {}, () => false);
  const counters = open();
  const usage = (model, meter = counters) => meter.geminiUsage().find((x) => x.model === model);
  return { open, counters, usage };
}

test('Gelijktijdige verzoeken delen de beschikbare TPM tot de meting binnenkomt', async (t) => {
  const { open, counters, usage } = fixture(t);
  const model = 'Gemma 4 26B · Google';
  const limit = usage(model).maxTpm;
  let resolve;
  const response = new Promise((done) => {
    resolve = done;
  });
  let calls = 0;
  const send = (target) =>
    google.generate({
      model: target,
      input: 'abc'.repeat(Math.floor(limit * 0.6)),
      images: [],
      counters,
      key: 'test',
      request: async () => {
        calls++;
        return response;
      },
    });
  const first = send(model);
  const reserved = usage(model);
  assert.ok(reserved.tpm > limit / 2);
  assert.equal(usage(model, open()).remainingTpm, limit - reserved.tpm);
  await assert.rejects(send(model), /429.*TPM/);
  assert.equal(calls, 1);
  assert.deepEqual(usage(model), reserved);
  const other = send('Gemini');
  resolve({
    ok: true,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: 'OK' }] } }],
      usageMetadata: { promptTokenCount: 123, totalTokenCount: 234 },
    }),
  });
  await Promise.all([first, other]);
  assert.equal(usage(model, open()).tpm, 123);
  assert.equal(counters.report().tokens, 468);
  counters.beginGemini(model, limit - 123)(limit);
  assert.equal(usage(model).remainingTpm, 0);
  assert.throws(() => counters.beginGemini(model, 1), /429/);
});

test('Lange tekst past bij Gemini en blijft zonder meetgegevens gereserveerd', async (t) => {
  const { counters, usage } = fixture(t);
  let calls = 0;
  const send = (model) =>
    google.generate({
      model,
      input: 'lange tekst '.repeat(20000),
      images: [],
      counters,
      key: 'test',
      request: async () => {
        calls++;
        return {
          ok: true,
          json: async () => ({ candidates: [{ content: { parts: [{ text: 'OK' }] } }] }),
        };
      },
    });
  const small = 'Gemma 4 26B · Google';
  await assert.rejects(send(small), /429/);
  assert.equal(usage(small).rpd, 0);
  assert.equal(await send('Gemini'), 'OK');
  assert.equal(calls, 1);
  assert.ok(usage('Gemini').tpm > 0);
});

for (const midnight of ['2026-07-02T07:00:00Z', '2026-12-02T08:00:00Z']) {
  test('Alleen RPD vervalt om middernacht Pacific ' + midnight, (t) => {
    let now = Date.parse(midnight) - 1000;
    t.mock.method(Date, 'now', () => now);
    const { counters, usage } = fixture(t);
    const model = 'Gemini';
    const finish = counters.beginGemini(model, 50);
    assert.equal(usage(model).rpd, 1);
    now += 1000;
    assert.equal(usage(model).rpd, 0);
    finish(15);
    assert.equal(usage(model).tpm, 15);
    assert.equal(usage(model).rpm, 1);
    now += 59000;
    assert.equal(usage(model).rpm, 0);
    assert.equal(usage(model).tpm, 0);
  });
}

test('De daglimiet blijft gelden na het verstrijken van de minuut', (t) => {
  let now = Date.parse('2026-07-02T10:00:00Z');
  t.mock.method(Date, 'now', () => now);
  const { counters, usage } = fixture(t);
  const { model, maxRpd } = google.profiles.reduce((a, b) => (a.maxRpd < b.maxRpd ? a : b));
  for (let i = 0; i < maxRpd; i++) {
    counters.beginGemini(model, 1);
    now += 60000;
  }
  assert.equal(usage(model).rpm, 0);
  assert.throws(() => counters.beginGemini(model, 1), /Daglimiet/);
  assert.equal(usage(model).rpd, maxRpd);
});
