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
    if (seen.length === 2) throw Error('still broken');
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
  assert.deepEqual(seen, ['suite', original, original, assertion, 'suite']);
  assert.equal(j.council.steps[0].state, 'Getest');
  assert.equal(fs.readFileSync(path.join(dir, 'tests', file), 'utf8'), original);
});

test('Een al herstelde test vraagt geen nieuw voorstel en telt alleen aanwezige bewijzen', async (t) => {
  const dir = temp(t),
    file = 'self-0-4.test.cjs',
    assertion = 'assert.equal(x, 12)';
  fs.writeFileSync(path.join(dir, 'tests', file), assertion);
  const step = {
    state: 'Open',
    evidence: { 0: { filename: file, assertion }, 1: { filename: file, assertion: 'obsolete' } },
  };
  repair.schedule([step], [{ file, message: 'test' }]);
  await repair.refresh(dir, step, 0, new Map(), new AbortController().signal, async () => 1);
  assert.deepEqual(Object.keys(step.evidence), ['0']);
  assert.equal(step.repairs.length, 0);
});
test('Een lange test en foutmelding behouden de exacte falende regel en bron', (t) => {
  const dir = temp(t),
    file = 'self-0-2.test.cjs';
  const msg = check.diagnostic(
    'failing tests: failure expected 9 ' +
      'X'.repeat(5000) +
      ' at (tests/standalone-check.cjs:102:10)',
  );
  fs.writeFileSync(
    path.join(dir, 'tests', file),
    "require('../src/sample.cjs')\n" +
      '// source data line...........\n'.repeat(100) +
      'assert.equal(actual,9);',
  );
  const result = repair.target(
    dir,
    { repairs: [{ file, message: msg }] },
    0,
    new Map([['src/sample.cjs', true]]),
  );
  assert.match(result.goal.slice(0, 850), /assert.equal\(actual,9\)/);
  assert.deepEqual(result.paths, ['src/sample.cjs']);
});

test('Een geblokkeerde test houdt later herstelde tests in hetzelfde hoofdstuk niet tegen', async (t) => {
  const dir = temp(t);
  const step = {
    repairs: [1, 2].map((n) => ({ file: 'self-0-' + n + '.test.cjs', message: 'old' })),
  };
  for (const item of step.repairs) fs.writeFileSync(path.join(dir, 'tests', item.file), item.file);
  await repair.refresh(
    dir,
    step,
    0,
    new Map(),
    new AbortController().signal,
    async (_, signal, probe) => {
      if (probe === 'self-0-1.test.cjs') throw Error('still failing');
      return 1;
    },
  );
  assert.deepEqual(step.repairs, [{ file: 'self-0-1.test.cjs', message: 'still failing' }]);
});

test('Een laatste contextvraag krijgt precies een antwoordpoging, ook na hervatten', () => {
  const s = {
    state: 'Open',
    attempts: 48,
    requestAt: 48,
    requests: [{ path: 'src/x.cjs', line: 15 }],
    unproductive: 4,
    reason: 'Missing context added.',
  };
  assert.equal(repair.finishRead({ ...s, reason: 'Invalid syntax' }), false);
  assert.equal(repair.finishRead(s), true);
  assert.equal(s.unproductive, 3);
  assert.equal(repair.finishRead({ ...s, unproductive: 4, requestAt: 49, attempts: 49 }), false);
});

test('Een andere fout in hetzelfde hoofdstuk krijgt eigen herstelruimte', () => {
  const steps = [{ repairRounds: 2 }];
  const fail = (n) =>
    repair.schedule(steps, [{ file: 'self-0-' + n + '.test.cjs', message: 'wrong' }]);
  assert.ok(fail(1));
  assert.ok(fail(1));
  assert.equal(fail(1), false);
  assert.ok(fail(2));
  assert.equal(steps[0].repairs[0].file, 'self-0-2.test.cjs');
});
test('Na herstel hervatten open stappen één keer met behoud van bewijs', () => {
  const steps = [
    { unproductive: 4, evidence: { a: 1 } },
    { state: 'Getest', unproductive: 4 },
  ];
  repair.resumeAfterRepair(steps);
  assert.equal(steps[0].unproductive, 2);
  assert.equal(steps[1].unproductive, 4);
  assert.deepEqual(steps[0].evidence, { a: 1 });
  steps[0].unproductive = 4;
  repair.resumeAfterRepair(steps);
  assert.equal(steps[0].unproductive, 4);
});
test('Systeemfout hervat het verantwoordelijke hoofdstuk en laat het testbestand intact', async (t) => {
  const dir = temp(t),
    file = 'daily-budget.test.cjs',
    name = 'src/usage/daily-budget.cjs';
  const body = "const day=require('../src/usage/daily-budget.cjs');\nassert.equal(day.limit,12.5)";
  fs.writeFileSync(path.join(dir, 'tests', file), body);
  const steps = [
    { files: ['src/other.cjs'], state: 'Open', afterRepair: true, unproductive: 4 },
    { state: 'Getest', files: [name] },
  ];
  assert.equal(
    repair.schedule(steps, [
      { system: true, file: '../bad.test.cjs', paths: [name], message: 'bad' },
    ]),
    false,
  );
  assert.ok(
    repair.schedule(steps, [{ system: true, file, paths: [name], message: 'Assertion line 2' }]),
  );
  const files = new Map([[name, {}]]);
  const selected = repair.target(dir, steps[1], 1, files);
  assert.deepEqual(selected.paths, [name]);
  assert.equal(selected.system, file);
  assert.match(selected.goal, /12.5/);
  await repair.refresh(
    dir,
    steps[1],
    1,
    files,
    new AbortController().signal,
    async (d, s, probe, only) => {
      assert.equal(probe, undefined);
      assert.deepEqual(only, [file]);
      return 1;
    },
  );
  assert.equal(steps[1].repairs.length, 0);
  repair.resumeAfterRepair(steps, true);
  assert.equal(steps[0].unproductive, 2);
  assert.equal(fs.readFileSync(path.join(dir, 'tests', file), 'utf8'), body);
});
