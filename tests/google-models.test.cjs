const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const google = require('../src/ai/google-models.cjs'),
  fleet = require('../src/ai/fleet.cjs');
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'google-meter-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return require('../src/usage/telemetry.cjs')(
    dir,
    {},
    () => false,
    () => true,
  );
}
test('Alleen geschikte, door de sleutel getoonde modellen met een positief profiel', () => {
  const entries = google.profiles.map((p) => ({
    name: 'models/' + p.id,
    supportedGenerationMethods: ['generateContent'],
  }));
  entries.push({ name: 'models/gemini-4-neon', supportedGenerationMethods: ['generateContent'] });
  assert.deepEqual(google.available(entries), google.names);
  assert.equal(google.names.length, 10);
  assert.ok(!google.names.includes('Gemini 4 Neon'));
  entries[0].supportedGenerationMethods = ['embedContent'];
  assert.ok(!google.available(entries).includes('Gemini'));
  assert.equal(google.vision('Gemini 4 Hydrogen'), true);
  assert.equal(google.vision('Gemma 4 31B · Google'), false);
});
test('Een echte modelnaam per aanvraag en geen verborgen redeneertekst in het eindantwoord', async (t) => {
  const counters = fixture(t);
  for (const x of google.profiles) {
    const answer = await google.generate({
      model: x.model,
      key: 'test',
      input: 'Kleur?',
      images: [],
      counters,
      request: async (url, params) => {
        assert.equal(
          url,
          'https://generativelanguage.googleapis.com/v1beta/models/' + x.id + ':generateContent',
        );
        assert.equal(params.redirect, 'error');
        assert.equal(JSON.parse(params.body).contents[0].parts[0].text, 'Kleur?');
        return {
          ok: true,
          json: async () => ({
            candidates: [
              { content: { parts: [{ thought: true, text: 'Intern' }, { text: 'Groen' }] } },
            ],
            usageMetadata: { promptTokenCount: 2, totalTokenCount: 7 },
          }),
        };
      },
    });
    assert.equal(answer, 'Groen');
  }
  assert.equal(counters.report().tokens, 7 * google.profiles.length);
  assert.ok(counters.geminiUsage().every((x) => x.rpm === 1 && x.rpd === 1 && x.tpm === 2));
});
test('Een model met minuutlimiet of 429 stopt, andere Google-modellen blijven beschikbaar', async (t) => {
  const counters = fixture(t),
    m = 'Gemini 3.8 Flash';
  for (let i = 0; i < 5; i++) counters.beginGemini(m)(321);
  assert.throws(() => counters.beginGemini(m), /429/);
  const q = 'Gemma 4 26B · Google';
  await assert.rejects(
    google.generate({
      model: q,
      input: 'Test',
      key: 'test',
      images: [],
      counters,
      request: async () => ({ ok: false, status: 429 }),
    }),
    /429/,
  );
  const r = fleet.describe({
    catalog: [],
    offline: [],
    quota: { windows: [], hold: true },
    extras: [],
    gemini: { models: google.names, status: 'Gekoppeld' },
    googleUsage: counters.geminiUsage(),
  });
  assert.equal(r.models.length, google.names.length - 2);
  assert.ok(!r.models.includes(q) && !r.models.includes(m) && r.models.includes('Gemini'));
  assert.equal(google.reason({ rpd: 20, maxRpd: 20 }), 'Daglimiet');
});
test('Een vertraagde Google-dienst gaat tijdelijk uit en blokkeert geen andere modelkeuze', async (t) => {
  const counters = fixture(t),
    model = 'Gemini 4 Hydrogen';
  await assert.rejects(
    google.generate({
      model,
      input: 'Test',
      key: 'test',
      images: [],
      counters,
      request: async () => {
        throw new DOMException('Time out', 'TimeoutError');
      },
    }),
  );
  const get = () => counters.geminiUsage().find((x) => x.model === model);
  assert.ok(get().until > Date.now());
  assert.match(get().reason, /Tijd/);
  assert.throws(() => counters.beginGemini(model), /429/);
  assert.doesNotThrow(() => counters.beginGemini('Gemini'));
  counters.success(model);
  assert.equal(get().reason, '');
});

test('Alleen Gemini zelfupdates vragen JSON aan', async (t) => {
  const counters = fixture(t);
  for (const [model, input, json] of [
    ['Gemini', 'Independent code review. Original goal:', true],
    ['Gemini', 'Hoi', false],
    ['Gemma 4 26B · Google', 'Independent code review. Original goal:', false],
  ]) {
    await google.generate({
      model,
      input,
      key: 'test',
      images: [],
      counters,
      request: async (_, params) => {
        assert.equal(
          JSON.parse(params.body).generationConfig?.responseMimeType,
          json ? 'application/json' : undefined,
        );
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: '{}' }] } }],
            usageMetadata: { promptTokenCount: 2, totalTokenCount: 3 },
          }),
        };
      },
    });
  }
});
