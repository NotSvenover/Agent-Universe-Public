const test = require('node:test');
const assert = require('node:assert/strict');
const groups = require('../src/ai/group-checks.cjs');
const probes = require('../src/ai/probe-recovery.cjs');
const check = require('../src/projects/self-check.cjs');
const root = require('../src/core/root.cjs');
const team = require('../src/ai/specialist-team.cjs');
const fields = [
  'Software architecture',
  'Frontend development',
  'Backend development',
  'UI and UX design',
  'Database and data management',
  'Memory management',
  'AI orchestration',
  'Performance optimization',
  'Accessibility',
  'Security',
  'Testing',
  'Code review',
  'Integration',
];
test('Specialist dispatch probes run against actual plan and reject unrelated requirements', async () => {
  const items = fields.map((x) => '- ' + x);
  const part = {
    goal:
      'Assign relevant responsibilities to specialists including:\n\n' +
      items.join('\n') +
      '\n\nOther work',
  };
  assert.equal(probes.target({ goal: 'Unrelated' }, { items, next: 1 }), undefined);
  assert.equal(probes.reviewScope({ goal: 'Unrelated' }, items), '');
  assert.match(
    probes.reviewScope(part, items.slice(-4)),
    /Security.*Testing.*Code review.*Integration.*Assign relevant/,
  );
  const code = items
    .map((_, next) => '{\n' + probes.roleProbe(probes.target(part, { items, next }).field) + '\n}')
    .join('\n');
  const signal = new AbortController().signal;
  assert.equal(await check.runTests(root, signal, code), fields.length);
  await assert.rejects(
    check.runTests(
      root,
      signal,
      probes.roleProbe(['Frontend development', 'Backend', 'Incorrect task']),
    ),
  );
});
test('Advisers run concurrently with distinct responsibilities and no duplicated roles', async () => {
  const c = {},
    calls = [];
  let peak = 0;
  const t = team.create(
    c,
    () => {},
    async (m, p, w) => {
      calls.push(w.name);
      peak = Math.max(peak, c.workers.filter((w) => w.state === 'Bezig').length);
      await new Promise((r) => setImmediate(r));
      return 'ok';
    },
    () => false,
    () => false,
  );
  await t.plan(
    'Project',
    'Frontend development, frontend development, database and data management, testing',
    '',
    '',
    ['a', 'b', 'c'],
    0,
  );
  assert.deepEqual(calls, ['Frontend', 'Gegevensbeheer', 'Tester']);
  assert.equal(peak, 3);
});
test('Wrong test paths are corrected only for real modules, guard remains active', () => {
  const files = new Map([['src/a.cjs', {}]]);
  const code = 'const a = require("./src/a.cjs");\nassert.equal(a(),1);';
  const fixed = probes.normalize(code, files);
  assert.match(fixed, /\.\.\/src\/a/);
  assert.equal(probes.normalize(code, new Map()), code);
  assert.match(check.probeIssue(root, code), /literal/);
  assert.equal(check.probeIssue(root, fixed), '');
  assert.match(check.probeIssue(root, fixed + '\nprocess.exit()'), /prohibited/);
  assert.match(check.probeIssue(root, 'const a=require("../src/a.cjs");'), /assert.equal/);
});
test('A group switch cannot reset read limits or mix diagnostics', () => {
  const step = {},
    a = { group: 1, next: 2 },
    b = { group: 0, next: 0 };
  assert.ok(groups.allowRead(step, a, false));
  assert.ok(groups.allowRead(step, b, false));
  assert.equal(groups.allowRead(JSON.parse(JSON.stringify(step)), a, false), false);
  probes.record(step, a, 'SyntaxError');
  probes.record(step, a, 'SyntaxError');
  assert.match(probes.advise(step, a, ['src/a.cjs']), /reproducer/);
  assert.doesNotMatch(probes.advise(step, b, ['src/a.cjs']), /reproducer/);
  assert.ok(probes.parseFailure('Unexpected end of JSON input'));
  assert.equal(probes.parseFailure('429'), false);
});

test('Changing only the test cannot resubmit a broken edit and vice versa', () => {
  const files = new Map([['src/a.cjs', { text: 'first' }]]);
  const edit = { path: 'src/a.cjs', start: 1, end: 1, code: 'broken(' };
  const reply = { edits: [edit], test: 'bad test' };
  const step = {};
  const keys = probes.fingerprints(reply, files);
  probes.reject(step, keys, 'Ongeldige syntaxis');
  assert.throws(
    () =>
      probes.guard(
        JSON.parse(JSON.stringify(step)),
        probes.fingerprints({ ...reply, test: 'changed' }, files),
      ),
    /syntax/,
  );
  files.get('src/a.cjs').text = 'new';
  probes.guard(step, probes.fingerprints(reply, files));
  probes.reject(step, keys, 'Supply a real node:test assertion.');
  assert.throws(
    () => probes.guard(step, probes.fingerprints({ ...reply, edits: [] }, files)),
    /invalid test/,
  );
  assert.equal(step.evidence, undefined);
});

test('Recovery distinguishes logic failures from presentation issues', () => {
  const { diagnosis } = require('../src/ai/continuous-update.cjs');
  assert.match(diagnosis({ message: 'dispatch rejected' }, 1), /state transitions/);
  assert.match(diagnosis({ group: 'CSS', message: 'width' }, 1), /cascade/);
});
