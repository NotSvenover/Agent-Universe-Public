const test = require('node:test');
const assert = require('node:assert/strict');
const page = require('node:fs').readFileSync(
  require('node:path').join(__dirname, '../ui/brain/scene.js'),
  'utf8',
);
test('Activiteit, geselecteerde rollen en overdrachten krijgen voorrang ongeacht aantal herinneringen', () => {
  const score = require('node:vm').runInNewContext(
    page.slice(page.indexOf('function iconPriority'), page.indexOf('function renderItems')) +
      ';iconPriority',
  );
  const now = 1700000000000;
  const rank = (id, fields = {}) =>
    score({ id, count: 1, ...fields }, 'focus', new Set(['sender']), now);
  const recent = rank('Tester', { work: [{ at: now - 5000 }] });
  assert.ok(recent > rank('Archive', { count: 20000, work: [{ at: now - 4000000 }] }));
  assert.ok(rank('Manager') > recent);
  assert.ok(rank('sender') > rank('Manager'));
  assert.ok(rank('active', { busy: true, count: 0 }) > rank('sender'));
  assert.ok(rank('focus') > rank('active', { busy: true }));
});
