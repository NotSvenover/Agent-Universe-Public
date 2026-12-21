const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const check = require('../src/projects/self-check.cjs');
const work = require('../src/ai/self-work.cjs');
const continuation = require('../src/ai/continuous-update.cjs');

function setup(t) {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ordered-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'tests'));
  t.mock.method(check, 'stage', () => dir);
  t.mock.method(continuation, 'wait', async () => {});
  const steps = [
    {
      title: 'MESSAGE COMPOSER',
      attempts: 12,
      unproductive: 4,
      state: 'Open',
      chapterFirst: true,
      focusedAttempts: { 0: true },
      specialistPass: true,
    },
    { title: 'OTHER SECTION', attempts: 5, state: 'Bezig', tests: 3 },
  ];
  const j = {
    id: 'test',
    selfEdit: true,
    task: 'Alleen een preview\n1. MESSAGE COMPOSER\n- FirstItem\n2. OTHER SECTION\n- SecondItem',
    team: [{}],
    council: { steps, replayReview: true },
  };
  const events = [];
  let assertion,
    sequence = 0;
  const run = () =>
    work.run({
      j,
      dir,
      models: ['Gemini'],
      save() {},
      allowed: () => true,
      signal: new AbortController().signal,
      specialists: {
        plan: async (title) => {
          events.push(title);
          if (events.length > 25) throw Error('Herhaallus');
          return true;
        },
        write: (m, input, bg, fn) => fn(m, input),
      },
      ask: async (m, p) => {
        if (p.startsWith('Independent'))
          return JSON.stringify({
            verified: true,
            safe: true,
            evidence: [{ group: 0, assertion }],
          });
        assertion =
          'assert.equal(' + (p.includes('FirstItem') ? 'one' : 'two') + ',true) // ' + ++sequence;
        return JSON.stringify({ edits: [], test: assertion, remaining: '' });
      },
    });
  return { events, run, steps, dir };
}
test('Hervatten kiest het eerste open hoofdstuk en laat een later hoofdstuk wachten tot de suite slaagt', async (t) => {
  const { events, run, steps } = setup(t);
  let probes = 0;
  t.mock.method(check, 'runTests', async (d, s, probe) => {
    if (!probe) events.push('suite');
    else if (++probes <= 2) throw Error('breedte');
    return 1;
  });
  await assert.rejects(run(), /Geen nieuwe bronwijzigingen/);
  assert.deepEqual(events, [
    'MESSAGE COMPOSER',
    'suite',
    'MESSAGE COMPOSER',
    'suite',
    'OTHER SECTION',
    'suite',
  ]);
  assert.equal(steps[1].tests, 4);
  assert.equal(steps[1].attempts, 6);
});
test('Een onderbroken eindcontrole wordt opnieuw gedraaid vóór de volgende specialist', async (t) => {
  const { events, run, steps, dir } = setup(t);
  let broken = true;
  t.mock.method(check, 'runTests', async (d, s, probe) => {
    if (!probe) {
      events.push('suite');
      if (broken) throw Error('controle afgebroken');
    }
    return 1;
  });
  await assert.rejects(run(), /controle afgebroken/);
  assert.equal(steps[1].attempts, 5);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'progress.json'))).cycle.awaitingSuite, 0);
  broken = false;
  await assert.rejects(run(), /Geen nieuwe bronwijzigingen/);
  assert.deepEqual(events, ['MESSAGE COMPOSER', 'suite', 'suite', 'OTHER SECTION', 'suite']);
});

test('Een doel in alinea’s blijft één groep met afzonderlijke controles', () => {
  const goal =
    'PROJECT: CHAT\n=====\n1. PRIMARY OBJECTIVE\n=====\n\nResponsive layout.\n\nPreserve\naccess.\n\nDutch labels.\n\n=====';
  const targets = work.requirements(goal);
  assert.equal(targets.length, 1);
  const focus = require('../src/ai/group-checks.cjs').focus({}, targets, 'Group 0 ' + goal);
  assert.deepEqual(focus.items, ['Responsive layout.', 'Preserve access.', 'Dutch labels.']);
});
