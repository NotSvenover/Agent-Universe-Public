const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { calculate, prefer, progress } = require('../src/memory/experience.cjs');
const { create } = require('../src/memory/memory.cjs');
const { testIds } = require('../src/projects/project-recovery.cjs');
const agent = {
  name: 'Analist',
  model: 'test',
  state: 'Klaar',
  result: 'De omgeving gebruikt een uniekevoorkeur voor vormgeving. De standaardkleur van de knop is groen.',
};
const job = { id: 'a', state: 'Klaar', created: 1, task: 'Beoordeel dit project', team: [agent] };
const fact = { agent: 'Database', key: 'f', text: 'gebruik een index', type: 'Bron' };
test('No fixed level cap and increasing thresholds', () => {
  for (const n of [1, 2, 3, 4, 50, 10000]) {
    const threshold = 20 * n * n;
    assert.equal(progress(threshold - 1).level, n - 1);
    assert.equal(progress(threshold).level, n);
    assert.equal(progress(threshold).next - threshold, 40 * n + 20);
  }
});
test('Repeated jobs, worker aliases, overlapping sources and duplicate recall keys count once', () => {
  const rows = [
    fact,
    { ...fact, key: 'other', text: 'gebruik  een index ' },
    { ...fact, key: 'private', hidden: true, text: 'hidden' },
  ];
  const jobs = [
    {
      ...job,
      team: [agent, agent, { name: 'Tester', state: 'Overgeslagen' }],
      council: { workers: [agent] },
    },
    job,
    { ...job, id: 'b', state: 'Fout' },
  ];
  const links = [
    { turn: 'a', from: ['f', 'f', 'other', 'private'] },
    { turn: 'b', from: ['f'] },
  ];
  const scores = calculate(rows, jobs, links);
  assert.equal(scores.length, 2);
  assert.deepEqual(scores[0].points, { knowledge: 2, reuse: 5 });
  assert.equal(scores[0].id, 'Gegevensbeheer');
  assert.equal(scores[1].xp, 10);
  assert.deepEqual(calculate(rows, jobs, links), scores);
});
test('Rehearsed checks and successful repairs do not multiply on rerun', () => {
  const check = (pass) => ({ checks: [{ name: 'Play', pass }] });
  const testJob = {
    ...job,
    studio: { tests: [check(false), check(true), check(true)] },
    council: {
      passed: 1040,
      testIds: ['x', 'x'],
      fixedTests: ['x', 'no'],
      steps: [
        {
          state: 'Getest',
          repairCounts: { file: 2 },
          resolvedIssues: [{ id: 'file' }],
          evidence: [
            { author: 'Analist', filename: 'a', assertion: 'assert(x)' },
            { author: 'Analist', filename: 'b', assertion: 'assert(x)' },
          ],
        },
      ],
    },
    selfEdit: true,
  };
  assert.deepEqual(calculate([], [testJob], [])[0].points, { tasks: 10, tests: 15, repairs: 45 });
  const ids = testIds('ok 1 - case A\nok 2 - case A\nok 3 - case B\n', true);
  assert.equal(ids.length, 2);
  assert.equal(testIds('not ok 3 - case A\n', false)[0], ids[0]);
});
test('A rating survives reopening, can be withdrawn, and does not create memories', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xp-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const m = create(dir),
    jobs = [job],
    first = m.view(jobs);
  const rate = (value) =>
    m.action(jobs, { id: 'a', key: first.rows[0].key, memory: { action: 'review', value } });
  assert.equal(m.experience(jobs).get('Analist'), 10);
  rate('good');
  rate('good');
  assert.equal(m.experience(jobs).get('Analist'), 30);
  assert.equal(create(dir).view(jobs).scores[0].xp, 30);
  rate('');
  assert.equal(m.experience(jobs).get('Analist'), 10);
  assert.equal(m.view(jobs).rows.length, first.rows.length);
});
test('Experience only reorders matching roles and preserves ties', () => {
  const choices = [['Frontend'], ['Backendontwikkelaar'], ['Architect']];
  assert.deepEqual(
    prefer(
      choices,
      new Map([
        ['Backend', 20],
        ['Tester', 500],
      ]),
    ),
    [choices[1], choices[0], choices[2]],
  );
  assert.deepEqual(prefer(choices), choices);
});
