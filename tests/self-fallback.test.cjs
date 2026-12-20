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
test('Een modelgrens wisselt binnen dezelfde poging zonder dubbele herinneringen of Codex', async (t) => {
  const args = setup(t),
    calls = [];
  args.models = ['Gemini', 'GitHub Copilot', 'Gemini 3.8 Flash', 'gpt-6.3-astra'];
  args.recall = () => 'marker-184';
  args.ask = async (m, s) => {
    calls.push([m, args.j.council.steps[0].attempts, s.split('marker-184').length - 1]);
    if (m === 'Gemini') throw Error('Google HTTP 429 · Daglimiet');
    if (m === 'Gemini 3.8 Flash') throw Error('Google HTTP 429 · Minuutlimiet');
    return '{"edits":[]}';
  };
  await assert.rejects(run(args), /0\/2/);
  assert.deepEqual(calls.slice(0, 3), [
    ['Gemini', 1, 1],
    ['Gemini 3.8 Flash', 1, 1],
    ['GitHub Copilot', 1, 1],
  ]);
  assert.ok(calls.slice(2).every(([m]) => m === 'GitHub Copilot'));
});
test('Stop tijdens een time-out sluit ook de uitwijkroute', async (t) => {
  const args = setup(t),
    ctrl = new AbortController();
  let calls = 0;
  args.signal = ctrl.signal;
  args.models = ['Gemini', 'GitHub Copilot'];
  args.ask = async () => {
    calls++;
    ctrl.abort();
    throw Error('timeout');
  };
  await assert.rejects(run(args), { name: 'AbortError' });
  assert.equal(calls, 1);
});
test('Bij de daggrens wijken alle Codex-varianten in dezelfde poging uit', async (t) => {
  const args = setup(t),
    calls = [];
  args.j.withoutCodex = false;
  args.models = ['gpt-6.3-astra', 'gpt-6.1-sol', 'Gemini'];
  args.ask = async (m) => {
    calls.push([m, args.j.council.steps[0].attempts]);
    if (m.startsWith('gpt-')) throw Error('Codex-reserve voor vandaag');
    return '{"edits":[]}';
  };
  await assert.rejects(run(args), /0\/2/);
  assert.equal(args.j.council.daySkipped, true);
  assert.deepEqual(calls.slice(0, 2), [
    ['gpt-6.3-astra', 1],
    ['Gemini', 1],
  ]);
  assert.ok(calls.slice(1).every(([name]) => name === 'Gemini'));
});
