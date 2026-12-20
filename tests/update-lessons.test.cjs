const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { describe } = require('../src/memory/update-lessons.cjs');
const assertion = 'assert.equal(result, true);',
  title = 'Een server weigert een ongeldige aanvraag zonder wijzigingen';
const body = "test('" + title + "',()=>{\n" + assertion + '\n});';
test('Een les vereist een eenduidige geteste bewering zonder geheimen', () => {
  assert.equal(describe(body, assertion), title);
  for (const s of [
    body + body,
    body.replace(title, 'Group 1'),
    body.replace(title, 'password ' + title),
    body.replace(title, title + '?'),
    body.replace(assertion, ''),
  ])
    assert.equal(describe(s, assertion), undefined);
});
test('Lopende update behoudt één projectpunt met specialisten, ook na herladen', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lessons-')),
    id = require('node:crypto').randomUUID(),
    folder = path.join(dir, 'self-work', id, 'tests');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(folder, { recursive: true });
  const filename = 'self-1-2.test.cjs';
  fs.writeFileSync(path.join(folder, filename), body);
  const evidence = {
    0: { filename, assertion },
    1: { filename, assertion, author: 'Backend', helpers: ['Tester', 'Tester'] },
    2: { filename: '../unsafe', assertion },
  };
  const jobs = [
    { id: 'p' },
    {
      id,
      rootId: 'p',
      state: 'Bezig',
      selfEdit: true,
      council: { steps: [{ title: 'security checks', evidence }] },
    },
  ];
  const open = () => require('../src/memory/memory.cjs').create(dir);
  const m = open(),
    rows = m.view(jobs).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].agent, 'Beveiliging');
  assert.deepEqual(rows[0].contributors, ['Backend', 'Tester']);
  assert.equal(open().view(jobs).rows[0].key, rows[0].key);
  m.action(jobs, { id: 'p', key: rows[0].key, memory: { action: 'hidden', value: true } });
  assert.equal(open().view(jobs).rows[0].hidden, true);
  assert.equal(m.view(jobs.slice(1)).rows.length, 0);
});
