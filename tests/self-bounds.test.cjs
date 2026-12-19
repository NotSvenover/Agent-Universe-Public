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
