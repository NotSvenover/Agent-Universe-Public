const test = require('node:test'),
  assert = require('node:assert/strict');
const { schedule, current } = require('../src/ai/focused-recovery.cjs');
const { focusGroups } = require('../src/ai/self-work.cjs');
test('Een geblokkeerde eis blokkeert geen andere eis en herstart herhaalt geen uitgeput werk', () => {
  const targets = ['first', 'second', 'third'];
  let s = { attempts: 48, unproductive: 4, evidence: { 1: { assertion: 'ok' } }, state: 'Open' };
  assert.ok(schedule(s, targets));
  assert.equal(current(s, targets), 'Group 0 first');
  assert.equal(focusGroups(targets, s)[0], 'Group 0 first');
  s = JSON.parse(JSON.stringify(s));
  assert.equal(schedule(s, targets), false);
  s.unproductive = 4;
  assert.ok(schedule(s, targets));
  assert.equal(current(s, targets), 'Group 2 third');
  s.unproductive = 4;
  assert.equal(schedule(s, targets), false);
  assert.equal(s.evidence[1].assertion, 'ok');
});
test('Open reparaties, klaar werk en volledig bewijs krijgen geen nieuwe schrijfronde', () => {
  for (const extra of [{ repairs: [{}] }, { state: 'Getest' }, { evidence: { 0: {} } }])
    assert.equal(schedule({ unproductive: 4, ...extra }, ['x']), false);
});
