const test = require('node:test'),
  assert = require('node:assert/strict');
const view = require('../src/learning/design-view.cjs'),
  apps = require('../src/learning/design-discovery.cjs'),
  learn = require('../src/learning/learning.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
test('Alleen publieke sites zonder toegangsgegevens of lokale adressen', () => {
  for (const s of [
    'http://example.org',
    'https://127.0.0.1',
    'https://[::1]',
    'https://foo.local',
    'https://user@example.com',
    'https://example.com:9010',
  ])
    assert.equal(view.allowed(new URL(s)), false);
  for (const ip of [
    '0.0.0.0',
    '10.1.1.1',
    '127.0.0.1',
    '169.254.169.254',
    '192.168.1.1',
    '172.16.0.1',
    '::1',
  ])
    assert.equal(view.publicIP(ip), false);
  assert.ok(view.publicIP('8.8.8.8'));
});
const items = () =>
  apps.discover(
    '### Task Management\n- [UI](https://example.org) - demo ([Source Code](https://github.com/test/web))',
    'https://github.com/ui/demo',
  );
test('De lijsten leveren aparte sites en apps met verifieerbare stijlkenmerken', () => {
  const [web, code] = items();
  assert.equal(web.length, 1);
  assert.equal(code.length, 2);
  const info = apps.analyze([
    {
      body: 'StyleSheet.create({heading:{fontSize: 28, padding: 18, color:"#abcdef"}})',
      url: 'example',
    },
  ]);
  assert.match(info.text, /28/);
  assert.deepEqual(info.palette, ['#abcdef']);
  assert.equal(apps.analyze([{ body: 'const a=1;' }]), null);
});
test('Voorbeelden blijven lokaal, beeld vervalt bij herstart en herstel wist de ronde', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const e = learn.create(dir, {
    find: async () => items(),
    scan: async () => ({ text: 'Desktop 40px, mobiel 25px', previews: [Buffer.from('test')] }),
    app: async () => ({ text: 'Flexbox' }),
    read: async () => '',
  });
  e.action({ key: 'start', limit: 1, design: true });
  await new Promise((r) => setImmediate(r));
  e.action({ key: 'stop' });
  await new Promise((r) => setImmediate(r));
  assert.equal(e.rows().length, 3);
  assert.ok(e.image(items()[0][0].key, 0));
  const reopened = learn.create(dir);
  assert.equal(reopened.rows().length, 3);
  assert.ok(reopened.rows().every((r) => !r.preview));
  reopened.action({ key: 'undo' });
  assert.equal(reopened.rows().length, 0);
});
