const assert = require('node:assert/strict'),
  test = require('node:test'),
  fs = require('node:fs'),
  path = require('node:path');
const { prepare, wait } = require('../src/ai/continuous-update.cjs');
const check = require('../src/projects/self-check.cjs');
const { run } = require('../src/ai/self-work.cjs');
test('Open eisen rouleren, pauze stopt wachttijd en voortgang hervat direct', async () => {
  const done = { state: 'Getest' },
    s = { state: 'Open', unproductive: 4, evidence: { 1: {} } };
  const steps = [done, s],
    goals = [[], ['a', 'b', 'c']],
    cycle = {};
  assert.ok(prepare(steps, goals, cycle, 10));
  assert.equal(s.focusIndex, 0);
  assert.ok(prepare(steps, goals, cycle, 20));
  assert.equal(s.focusIndex, 2);
  assert.equal(cycle.nextAt, 2020);
  for (let i = 0; i < 8; i++) prepare(steps, goals, cycle, 100);
  assert.equal(cycle.nextAt, 20100);
  await wait(
    { nextAt: Date.now() + 900000 },
    new AbortController().signal,
    () => {},
    async (ms) => assert.equal(ms, 20000),
  );
  s.itemChecks = { 0: { first: {} } };
  prepare(steps, goals, cycle, 100);
  assert.equal(cycle.nextAt, 100);
  assert.deepEqual(done, { state: 'Getest' });
  const ctrl = new AbortController();
  const waiting = wait({ nextAt: Date.now() + 60000 }, ctrl.signal, () => {});
  ctrl.abort();
  await assert.rejects(waiting, { name: 'AbortError' });
  s.evidence[0] = {};
  prepare(steps, goals, cycle, 101);
  assert.equal(cycle.nextAt, 101);
  s.state = 'Getest';
  assert.equal(prepare(steps, goals, cycle), false);
});
test('Een uitgeputte update gaat zonder handmatig hervatten door tot een volledige eindcontrole', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'continuous-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'tests'));
  t.mock.method(check, 'stage', () => dir);
  t.mock.method(require('../src/ai/continuous-update.cjs'), 'wait', async () => {});
  let suites = 0;
  t.mock.method(check, 'runTests', async (d, s, probe) => {
    if (!probe) suites++;
    return 1;
  });
  const j = {
    id: 'test',
    selfEdit: true,
    task: 'Memory search',
    team: [{}],
    council: {
      continueUntilTested: true,
      replayReview: true,
      steps: [
        {
          title: 'Memory search',
          attempts: 48,
          state: 'Open',
          chapterFirst: true,
          unproductive: 4,
          specialistPass: true,
          focusedAttempts: { 0: true },
        },
      ],
    },
  };
  const assertion = 'assert.equal(result,2)';
  const specialists = { plan: async () => true, write: (model, input, bg, fn) => fn(model, input) };
  await assert.rejects(
    run({
      j,
      dir,
      specialists,
      models: ['Gemini'],
      save() {},
      allowed: () => true,
      signal: new AbortController().signal,
      ask: async (m, input) => {
        if (!suites) return '{"edits":[]}';
        return JSON.stringify(
          input.startsWith('Independent')
            ? { safe: true, verified: true, evidence: [{ group: 0, assertion }] }
            : { edits: [], test: assertion, remaining: '' },
        );
      },
    }),
    /Geen nieuwe bronwijzigingen/,
  );
  assert.equal(suites, 2);
  assert.equal(j.council.steps[0].state, 'Getest');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'progress.json'))).cycle.round, 2);
});

test('Identieke afgewezen code wordt niet opnieuw uitgevoerd en hervatten reset de limiet niet', () => {
  const { attempt, proposal } = require('../src/ai/continuous-update.cjs');
  const s = { title: 'Opslag', evidence: {} },
    reply = { test: 'assert.ok(x)', edits: [] };
  attempt(s);
  s.guard.rejected.push(proposal(s, reply));
  assert.throws(() => proposal(s, reply), /afgewezen/);
  assert.ok(proposal(s, { ...reply, test: 'assert.ok(y)' }));
  for (let i = 1; i < 6; i++) attempt(s);
  assert.throws(() => attempt(JSON.parse(JSON.stringify(s))), /zes pogingen/);
  s.evidence[0] = {};
  attempt(s);
  assert.equal(s.guard.tries, 1);
});

test('Een afgewezen externe bijdrage blijft open en start geen schrijfronde', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'submitted-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const title = 'Controleer geheugen',
    filename = 'self-0-1.test.cjs',
    assertion = 'assert.equal(result,2)';
  fs.mkdirSync(path.join(dir, 'tests'));
  fs.writeFileSync(path.join(dir, 'tests', filename), assertion);
  t.mock.method(check, 'stage', () => dir);
  let suites = 0,
    reviews = 0;
  t.mock.method(check, 'runTests', async (d, s, probe) => {
    if (!probe) suites++;
    return 1;
  });
  const step = {
    state: 'Open',
    title,
    attempts: 0,
    submission: { checks: { 0: { filename, assertion } }, files: [] },
  };
  const j = {
    id: 'verify',
    task: title,
    selfEdit: true,
    team: [{}],
    council: { steps: [step], replayReview: true, continueUntilTested: true },
  };
  await assert.rejects(
    run({
      j,
      dir,
      models: ['Gemini'],
      save() {},
      allowed: () => true,
      signal: new AbortController().signal,
      specialists: { write: (m, input, bg, fn) => fn(m, input) },
      ask: async (m, input) => {
        assert.match(input, /^Independent code review/);
        reviews++;
        return JSON.stringify({ verified: false, safe: true, missing: 'Missing fixture' });
      },
    }),
    /Beoordeling open/,
  );
  assert.equal(reviews, 1);
  assert.equal(suites, 1);
  assert.equal(step.attempts, 0);
  assert.equal(step.state, 'Open');
  assert.ok(!step.evidence?.[0]);
});

test('Een hoofdstuk geeft andere taken ruimte en bewaart afwijzingen na hervatten', () => {
  const { begin, proposal } = require('../src/ai/continuous-update.cjs');
  const step = { state: 'Open', evidence: {}, attempts: 8 };
  const reply = { edits: [], test: 'assert.equal(width, 680)' };
  for (let i = 0; i < 6; i++) assert.ok(begin(step, {}));
  step.guard.rejected.push(proposal(step, reply));
  const resumed = JSON.parse(JSON.stringify(step));
  assert.equal(begin(resumed, {}), false);
  assert.equal(resumed.unproductive, 4);
  assert.ok(begin(resumed, { round: 1 }));
  assert.throws(() => proposal(resumed, reply), /afgewezen/);
});

test('Preview herstelt na drie stille rondes en een mislukte breedtecontrole', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'preview-retry-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'tests'));
  t.mock.method(check, 'stage', () => dir);
  const rounds = [];
  t.mock.method(require('../src/ai/continuous-update.cjs'), 'wait', async (cycle) => {
    rounds.push(cycle.round);
    if (rounds.length > 10) throw Error('Geen voortgang');
  });
  const task =
    'Alleen een preview\n1. MESSAGE COMPOSER\n- Display control\n2. OTHER SECTION\n- SeparateZZ';
  const j = {
    id: 'test',
    selfEdit: true,
    task,
    team: [{}],
    council: {
      replayReview: true,
      steps: [
        {
          title: 'MESSAGE COMPOSER',
          state: 'Open',
          attempts: 8,
          unproductive: 4,
          chapterFirst: true,
          specialistPass: true,
          focusedAttempts: { 0: true },
        },
        {
          title: 'OTHER SECTION',
          state: 'Getest',
          attempts: 4,
          evidence: { 0: { assertion: 'prior' } },
        },
      ],
    },
  };
  let probes = 0,
    corrected = false;
  t.mock.method(check, 'runTests', async (d, s, probe) => {
    if (probe && ++probes <= 8) throw Error('Assertion line 19: panel width');
    return 1;
  });
  const specialists = { plan: async () => true, write: (model, input, bg, fn) => fn(model, input) };
  let assertion;
  await assert.rejects(
    run({
      j,
      dir,
      specialists,
      models: ['Gemini'],
      save() {},
      allowed: () => true,
      signal: new AbortController().signal,
      ask: async (m, p) => {
        if (p.startsWith('Independent'))
          return JSON.stringify({
            verified: true,
            safe: true,
            evidence: [{ group: 0, assertion }],
          });
        if (p.includes('panel width') && p.includes('Previous proposed')) corrected = true;
        assertion = 'assert.equal(width,680) // ' + probes;
        return JSON.stringify({ edits: [], test: assertion, remaining: '' });
      },
    }),
    /Geen nieuwe bronwijzigingen/,
  );
  assert.ok(corrected);
  assert.ok(rounds.includes(5));
  assert.equal(j.council.steps[0].state, 'Getest');
  assert.equal(j.council.steps[1].attempts, 4);
  assert.equal(j.council.continueUntilTested, true);
});
