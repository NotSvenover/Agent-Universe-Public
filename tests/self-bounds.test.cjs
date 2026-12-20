const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { run } = require('../src/ai/self-work.cjs');
const check = require('../src/projects/self-check.cjs');
function setup(t) {
  const dir = fs.mkdtempSync(
    require('node:path').join(require('node:os').tmpdir(), 'univ-switch-'),
  );
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  t.mock.method(check, 'runTests', async () => 1);
  const j = {
    id: require('node:crypto').randomUUID(),
    task: '1. MEMORY SEARCH\nImprove memory\n2. UI DESIGN\nCheck layout',
    council: {},
    team: [{}],
    withoutCodex: true,
  };
  return { dir, j, signal: new AbortController().signal, allowed: () => true, save() {} };
}
test('Afgekeurde voorstellen blijven begrensd per onderdeel na hervatten', async (t) => {
  const args = setup(t);
  let calls = 0;
  args.models = ['Gemini'];
  args.ask = async () => {
    calls++;
    return '{"edits":[]}';
  };
  for (let i = 0; i < 2; i++) {
    await assert.rejects(run(args), /vier pogingen/);
    assert.equal(calls, 8);
    assert.deepEqual(
      args.j.council.steps.map((s) => s.unproductive),
      [4, 4],
    );
  }
});

test('Nieuw bewijs bij poging vier houdt de focus op hetzelfde hoofdstuk', async (t) => {
  const args = setup(t),
    calls = [];
  args.models = ['Gemini', 'GitHub Copilot'];
  const assertion = 'assert.equal(actual, expected)';
  args.ask = async (model, input) => {
    if (input.startsWith('Independent'))
      return JSON.stringify({
        safe: true,
        verified: false,
        missing: 'next',
        evidence: [{ group: 0, assertion }],
      });
    calls.push([args.j.council.steps[0].state === 'Bezig' ? 1 : 2, model]);
    return calls.length === 4
      ? JSON.stringify({ edits: [], test: assertion, remaining: 'next' })
      : '{"edits":[]}';
  };
  await assert.rejects(run(args), /vier pogingen/);
  assert.deepEqual(
    calls.map((x) => x[0]),
    [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2],
  );
  assert.notEqual(calls[0][1], calls[1][1]);
});
test('Een oud vastgelopen hoofdstuk krijgt eenmalig hulp van een ander model', async (t) => {
  const args = setup(t),
    calls = [];
  args.models = ['Gemini', 'GitHub Copilot'];
  args.j.council.steps = [
    { state: 'Open', attempts: 48, unproductive: 4, model: 'Gemini' },
    { state: 'Open', attempts: 0 },
  ];
  args.ask = async (m) => {
    calls.push(m);
    return '{"edits":[]}';
  };
  for (let i = 0; i < 2; i++) {
    await assert.rejects(run(args), /vier pogingen/);
    assert.equal(calls.length, 5);
    assert.equal(calls[0], 'GitHub Copilot');
  }
});
