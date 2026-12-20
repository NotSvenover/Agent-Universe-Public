const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const check = require('../src/projects/self-check.cjs');
const repair = require('../src/ai/repair-tests.cjs');
const { run } = require('../src/ai/self-work.cjs');
function temp(t) {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'univ-repair-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'tests'));
  return dir;
}
test('Eindcontrole verzamelt meerdere fouten met hun originele bestandsnaam', async (t) => {
  const dir = temp(t);
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'src', 'example.cjs'), 'module.exports = 2;');
  for (const i of [1, 2])
    fs.writeFileSync(
      path.join(dir, 'tests', 'self-' + i + '-3.test.cjs'),
      "const assert=require('node:assert/strict');require('node:test')('example',()=>assert.equal(require('../src/example.cjs'),1))",
    );
  await assert.rejects(check.runTests(dir, new AbortController().signal), (e) => {
    assert.deepEqual(e.regressions.map((x) => x.file).sort(), [
      'self-1-3.test.cjs',
      'self-2-3.test.cjs',
    ]);
    assert.match(e.regressions[0].message, /2 !== 1/);
    return true;
  });
});
test('Herstel raakt uitsluitend betrokken bewijs en stopt na twee rondes, ook na herladen', () => {
  const file = 'self-1-2.test.cjs',
    failures = [{ file, message: 'wrong result' }];
  const steps = [
    { state: 'Getest' },
    { state: 'Getest', evidence: { 0: { filename: file }, 1: { filename: 'keep' } } },
  ];
  assert.equal(repair.schedule(steps, [{ file: '../' + file }]), false);
  assert.equal(repair.schedule(steps, failures), true);
  assert.equal(steps[0].state, 'Getest');
  assert.equal(steps[1].state, 'Open');
  assert.deepEqual(Object.keys(steps[1].evidence), ['1']);
  assert.equal(repair.schedule(steps, failures), true);
  steps[1].unproductive = 4;
  const saved = JSON.parse(JSON.stringify(steps));
  assert.equal(repair.schedule(saved, failures), false);
  assert.equal(saved[1].unproductive, 4);
});
test('Eindfout leidt automatisch tot herstel, origineel opnieuw testen en volledige hercontrole', async (t) => {
  const dir = temp(t),
    file = 'self-0-1.test.cjs',
    original = 'original regression test';
  fs.writeFileSync(path.join(dir, 'tests', file), original);
  t.mock.method(check, 'stage', () => dir);
  const seen = [];
  t.mock.method(check, 'runTests', async (_, signal, probe) => {
    seen.push(probe || 'suite');
    if (seen.length === 1)
      throw Object.assign(Error('regression'), {
        regressions: [{ file, message: 'wrong result' }],
      });
    return 1;
  });
  const j = {
    id: 'job',
    task: 'Repair memory',
    team: [{}],
    council: {
      replayReview: true,
      steps: [
        {
          title: 'Repair memory',
          state: 'Getest',
          attempts: 1,
          evidence: { 0: { filename: file } },
        },
      ],
    },
  };
  const assertion = 'assert.equal(result, 2)';
  const prompts = [];
  await assert.rejects(
    run({
      j,
      dir,
      models: ['Gemini'],
      save() {},
      allowed: () => true,
      signal: new AbortController().signal,
      ask: async (m, input) => {
        prompts.push(input);
        return JSON.stringify(
          input.startsWith('Independent')
            ? { safe: true, verified: true, evidence: [{ group: 0, assertion }] }
            : { edits: [], test: assertion, remaining: '' },
        );
      },
    }),
    /Geen nieuwe bronwijzigingen/,
  );
  assert.match(prompts[0], /original regression test/);
  assert.deepEqual(seen, ['suite', original, assertion, 'suite']);
  assert.equal(j.council.steps[0].state, 'Getest');
  assert.equal(fs.readFileSync(path.join(dir, 'tests', file), 'utf8'), original);
});
