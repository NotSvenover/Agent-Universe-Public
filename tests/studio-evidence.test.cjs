const { assess } = require('../src/ai/studio-evidence.cjs'),
  assert = require('node:assert/strict'),
  test = require('node:test');
test('Onbewezen gameplay wordt niet afgerond', async () => {
  await assert.rejects(
    assess({
      task: 'Maak de game werkend',
      session: {},
      actions: [],
      report: '',
      signal: new AbortController().signal,
      models: [],
      phase() {},
    }),
    /Nog niet afgerond/,
  );
});
