const test = require('node:test'),
  assert = require('node:assert/strict'),
  google = require('../src/ai/google-models.cjs');

for (const [model, id] of [
  ['Gemini Helium', 'gemini-helium'],
  ['Gemini 2.5 Flash-Lite', 'gemini-2.5-flash-lite'],
]) {
  test(model + ' gebruikt het exacte Google-model en de projectlimieten', () => {
    const entry = { name: 'models/' + id, supportedGenerationMethods: ['generateContent'] };
    const other = { ...entry, name: 'models/gemini-4-helium' };
    assert.deepEqual(google.available([other, entry]), [model]);
    assert.deepEqual(
      google.available([other, { ...entry, supportedGenerationMethods: ['countTokens'] }]),
      [],
    );
    assert.deepEqual(
      google.profiles.find((p) => p.model === model),
      {
        model,
        id,
        maxRpm: 5,
        maxTpm: 250000,
        maxRpd: 20,
      },
    );
  });
}
