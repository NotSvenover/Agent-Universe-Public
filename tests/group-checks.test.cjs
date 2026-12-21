const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const groups = require('../src/ai/group-checks.cjs');
const work = require('../src/ai/self-work.cjs');
const check = require('../src/projects/self-check.cjs');
test('Eén oude aanname is geen bewijs voor vier contextbronnen', () => {
  const target = '- Current conversation. - Earlier chats. - Project. - Project files.';
  const old = { filename: 'self-9-3.test.cjs', assertion: 'assert.equal(row.type, "Aanname")' };
  const step = { state: 'Getest', evidence: { 0: old } };
  groups.recheck(step, [target]);
  assert.equal(step.state, 'Open');
  assert.deepEqual(step.evidence, {});
  assert.equal(step.priorChecks[0], old);
  const f = groups.focus(step, [target], 'Group 0 ' + target);
  assert.equal(f.items.length, 4);
  const proof = {
    safe: true,
    items: [0, 1, 2, 3].map((item) => ({ item, assertion: old.assertion })),
  };
  const partial = groups.collect(f, proof, old.assertion, old.filename, new Map());
  assert.deepEqual(Object.keys(partial), ['0']);
  assert.equal(groups.complete(f, partial, new Map(), old.filename), false);
  assert.equal(groups.collect(f, proof, '', 'other', new Map()), undefined);
  assert.equal(
    groups.collect(f, { ...proof, safe: false }, old.assertion, old.filename, new Map()),
    undefined,
  );
});
test('Vier losse deeltests worden pas na heruitvoering en onafhankelijke goedkeuring één groep', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'universe-checklist-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'tests'));
  t.mock.method(check, 'stage', () => dir);
  let calls = 0,
    replayed = 0;
  t.mock.method(check, 'runTests', async (d, s, probe) => {
    if (probe) replayed++;
    return 1;
  });
  const task =
    'Alleen een preview\n1. MESSAGE COMPOSER\n- Display control\n- Test input\n- Align icons\n- Dark colors\n2. OTHER SECTION\n- SeparateZZ';
  const j = {
    id: 'test',
    selfEdit: true,
    task,
    team: [{}],
    council: {
      replayReview: true,
      steps: [
        { title: 'MESSAGE COMPOSER', state: 'Open', attempts: 0 },
        {
          title: 'OTHER SECTION',
          state: 'Getest',
          attempts: 1,
          evidence: { 0: { assertion: 'prior' } },
        },
      ],
    },
  };
  let assertion;
  const seen = [];
  await assert.rejects(
    work.run({
      j,
      dir,
      models: ['Gemini'],
      save() {},
      allowed: () => true,
      signal: new AbortController().signal,
      ask: async (m, p) => {
        if (p.startsWith('Independent'))
          return JSON.stringify({
            verified: true,
            safe: true,
            missing: '',
            items: [{ item: calls - 1, assertion }],
            evidence: [{ group: 0, assertion }],
          });
        seen.push(p.includes('test item ' + calls + ' first') && !j.council.steps[0].evidence?.[0]);
        assertion = 'assert.equal(actual' + calls + ', true)';
        calls++;
        return JSON.stringify({ edits: [], test: assertion, remaining: '' });
      },
    }),
    /Geen nieuwe bronwijzigingen/,
  );
  assert.equal(calls, 4);
  assert.deepEqual(seen, [true, true, true, true]);
  assert.equal(replayed, 10);
  assert.equal(Object.keys(j.council.steps[0].evidence[0].items).length, 4);
  assert.equal(j.council.steps[0].state, 'Getest');
});
test('Two unsuccessful attempts rotate within one group and preserve proof on restart', () => {
  const target = '- First. - Second. - Third.';
  let step = { itemChecks: { 0: { 1: { filename: 'saved' } } } };
  const next = () => groups.focus(step, [target], 'Group 0 ' + target);
  assert.equal(next().next, 0);
  assert.equal(groups.advance(step, next()), false);
  step = JSON.parse(JSON.stringify(step));
  assert.equal(groups.advance(step, next()), true);
  assert.equal(next().next, 2);
  assert.equal(groups.advance(step, next()), false);
  assert.equal(groups.advance(step, next()), true);
  assert.equal(next().next, 0);
  assert.deepEqual(step.itemChecks, { 0: { 1: { filename: 'saved' } } });
  assert.equal(step.evidence, undefined);
  step.itemChecks[0][0] = { filename: 'new' };
  assert.equal(next().next, 2);
});
test('Rejected UI probes switch items inside a chapter without carrying stale layout feedback', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'retry-items-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'tests'));
  t.mock.method(check, 'stage', () => dir);
  t.mock.method(require('../src/ai/continuous-update.cjs'), 'wait', async () => {});
  const ctrl = new AbortController();
  const steps = [
    {
      title: 'MESSAGE COMPOSER',
      state: 'Open',
      attempts: 0,
      failedProbe: {
        message: 'Supply a real node:test assertion importing a source module',
        proposal: 'old panel width',
        group: 'Group 0 - Input - Send',
      },
    },
    { title: 'OTHER SECTION', state: 'Open', attempts: 0 },
  ];
  const j = {
    id: 'test',
    selfEdit: true,
    task: 'Alleen een preview\n1. MESSAGE COMPOSER\n- Input\n- Send\n2. OTHER SECTION\n- Later',
    team: [{}],
    council: { steps, replayReview: true },
  };
  const seen = [];
  t.mock.method(check, 'runTests', async (d, s, probe) => {
    if (probe) throw Error('Assertion line 12');
    return 1;
  });
  await assert.rejects(
    work.run({
      j,
      dir,
      models: ['Gemini'],
      save() {},
      allowed: () => true,
      signal: ctrl.signal,
      specialists: { plan: async () => true, write: (m, input, bg, fn) => fn(m, input) },
      ask: async (m, p) => {
        seen.push([p.match(/test item (\d+) first/)?.[1], p.includes('old panel width')]);
        if (seen.length >= 3) ctrl.abort();
        return JSON.stringify({
          edits: [],
          test: 'assert.equal(value,' + seen.length + ')',
          remaining: '',
        });
      },
    }),
    { name: 'AbortError' },
  );
  assert.deepEqual(seen, [
    ['0', false],
    ['0', false],
    ['1', false],
  ]);
  assert.equal(steps[1].attempts, 0);
});

test('No endless reads across restarts and retries of the same item', () => {
  const step = {};
  const f = { group: 0, items: ['one', 'two'], next: 0 };
  assert.ok(groups.allowRead(step, f, false));
  const resumed = JSON.parse(JSON.stringify(step));
  assert.equal(groups.allowRead(resumed, f, true), false);
  assert.equal(groups.advance(resumed, f), false);
  assert.equal(groups.allowRead(resumed, f, false), false);
  assert.ok(groups.advance(resumed, f));
  assert.equal(resumed.itemCursor[0].index, 1);
  assert.ok(groups.allowRead(resumed, { ...f, next: 1 }, false));
  assert.equal(resumed.evidence, undefined);
});
test('The review example follows the selected item rather than defaulting to zero', () => {
  const msg = groups.review({ group: 0, items: ['one', 'two'], next: 1 });
  assert.ok(msg.includes('item 1 independently: two'));
  assert.ok(msg.includes('"item":1'));
});
