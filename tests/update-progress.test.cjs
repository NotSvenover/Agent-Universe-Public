const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const progress = require('../src/ai/update-progress.cjs');
const js = fs.readFileSync(path.join(__dirname, '../ui/app/app.js'), 'utf8');
const meter = vm.runInNewContext(
  js.slice(js.indexOf('function updateMeter('), js.indexOf('function progressClock(')) +
    ';updateMeter',
  { esc: String },
);
test('De balk volgt bewijs zonder pogingnummers of verouderde groepen mee te tellen', () => {
  const j = {
    selfEdit: true,
    state: 'Bezig',
    selfTask: '1. MEMORY SEARCH\n- a\n- b\n- c\n- d\n- e\n2. UI DESIGN\n- f',
    council: { steps: [{ attempts: 48, evidence: { 0: {}, 9: {} } }, { state: 'Open' }] },
  };
  assert.equal(meter({}), '');
  assert.equal(progress({ ...j, selfEdit: false }), null);
  j.updateProgress = progress(j);
  assert.deepEqual(j.updateProgress, {
    proven: 1,
    total: 3,
    checked: 4,
    items: 6,
    ready: 0,
    gaps: 0,
    chapter: { number: 1, checked: 4, items: 5 },
  });
  assert.match(meter(j), /33%/);
  assert.match(meter(j), /67%.*4 van 6 deelvereisten bewezen/);
  j.council.steps[0].evidence[1] = {};
  j.updateProgress = progress(j);
  j.state = 'Fout';
  assert.match(meter(j), /67%.*value="2" max="3".*Gestopt bij fout/);
  j.updateProgress = { proven: 200, total: 201 };
  assert.match(meter(j), /99%/);
});

test('Saved items count once, with separate review and repair status', () => {
  const proof = { filename: 'self-0-1.test.cjs', assertion: 'assert.equal(a, true)' };
  const step = { itemChecks: { 0: { 0: proof, 1: proof, 9: proof } } };
  const job = {
    selfEdit: true,
    task: '1. FIRST SECTION\n- a\n- b\n2. NEXT SECTION\n- c',
    council: { steps: [step, {}] },
  };
  assert.equal(progress(job).checked, 1);
  step.itemChecks[0][1] = { ...proof, assertion: 'assert.equal(b, true)' };
  assert.equal(progress(job).ready, 1);
  assert.equal(progress(job).proven, 0);
  step.groupReviews = { 0: { missing: 'integration' } };
  assert.equal(progress(job).gaps, 1);
  step.repairs = [{ file: proof.filename }];
  assert.equal(progress(job).checked, 0);
});

test('Chat 2.0 builds in order before final checks, preserving original evidence and totals', () => {
  const titles = [
    'PRIMARY OBJECTIVE',
    'EXECUTION RULES',
    'AI MODEL AND AGENT MANAGEMENT',
    'CHAT VIEW',
  ];
  const steps = titles.map((title) => ({ title, state: 'Open' }));
  const j = {
    selfEdit: true,
    task: titles.map((title, i) => i + 1 + '. ' + title + '\n- item').join('\n'),
    council: { steps },
  };
  const next = require('../src/ai/group-checks.cjs').nextChapter;
  assert.equal(next(steps), 2);
  assert.equal(progress(j).chapter.number, 3);
  assert.equal(progress(j).checked, 0);
  assert.equal(progress(j).items, 4);
  steps[2].state = 'Getest';
  assert.equal(next(steps), 3);
  steps[3].state = 'Getest';
  assert.equal(next(steps), 1);
  steps[1].state = 'Getest';
  assert.equal(next(steps), 0);
  steps[0].state = 'Getest';
  assert.equal(next(steps), -1);
  steps[2].repairs = [{}];
  assert.equal(next(steps), 2);
  assert.equal(progress(j).items, 4);
  assert.equal(next([{ title: 'Other' }, ...steps]), 0);
});
