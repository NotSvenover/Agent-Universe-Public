const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs');
const policy = require('../src/ai/studio-policy.cjs'),
  { assess } = require('../src/ai/studio-evidence.cjs');
test('Complexe opdrachten geven sterke toegestane modellen voorrang zonder kandidaten toe te voegen', () => {
  const ranked = [
    'gpt-6.3-astra',
    'Claude · Opus 5',
    'Claude · Sonnet 5',
    'gpt-6.1-sol',
    'Gemini 4 Hydrogen',
    'GitHub Copilot',
    'Gemini',
    'Gemini 3.5 Flash-Lite',
    'Qwen Coder 3B',
  ];
  const input = Object.freeze(ranked.slice().reverse());
  assert.deepEqual(policy.rank(input, true), ranked);
  assert.deepEqual(policy.rank(input, false), input);
  assert.deepEqual(policy.rank(['Qwen 3 4B'], true), ['Qwen 3 4B']);
});
test('Visuele opdracht wordt onderscheiden van code of simpele handeling', () => {
  for (const task of [
    'build a city',
    'maak een wereld',
    'bouw een stad met scripts',
    'ontwerp de UI',
    'maak een tycoon',
    'bouw de lobby',
  ])
    assert.equal(policy.needsImage(task), true, task);
  for (const task of ['build a block', 'voer dit uit', 'alleen script voor stad', 'fix het script'])
    assert.equal(policy.needsImage(task), false, task);
});
test('Alle gevraagde doelen vereisen bewijs', () => {
  const ok = {
    actions: 1,
    goalsMet: true,
    visual: true,
    imagePass: true,
    gameplay: true,
    played: true,
    open: 'geen',
  };
  assert.equal(policy.complete(ok), true);
  for (const [k, v] of Object.entries({
    actions: 0,
    goalsMet: false,
    imagePass: false,
    played: false,
    open: 'spawn ontbreekt',
  }))
    assert.equal(policy.complete({ ...ok, [k]: v }), false, k);
});
test('Screenshot gaat naar beoordelaar en wordt verwijderd bij succes en afkeuring', async () => {
  const png =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0yYAAAAASUVORK5CYII=';
  let file;
  const args = {
    task: 'Bouw de stad',
    actions: [{ check: 'readback' }],
    session: { capture: async () => 'data:image/png;base64,' + png },
    signal: new AbortController().signal,
    models: ['Gemini'],
    eligible: () => true,
    phase() {},
    report: 'Stad teruggelezen',
  };
  for (const pass of [true, false]) {
    file = null;
    const result = assess({
      ...args,
      judge: async (m, input, frames) => {
        file = frames[0];
        assert.equal(fs.readFileSync(file, 'base64'), png);
        return JSON.stringify({ goalsMet: true, imagePass: pass, details: 'beeld gecontroleerd' });
      },
    });
    if (pass) assert.match(await result, /Gemini/);
    else await assert.rejects(result, /Nog niet afgerond/);
    assert.ok(file);
    assert.equal(fs.existsSync(file), false);
  }
  await assert.rejects(assess({ ...args, session: {} }), /Geen bruikbaar Studio-beeld/);
});
