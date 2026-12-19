const assert = require('node:assert/strict'),
  fs = require('fs'),
  p = require('path'),
  os = require('os'),
  cp = require('child_process'),
  { randomUUID } = require('crypto');
const { id } = require('../src/core/laptop.cjs');
const { create } = require('../src/core/device-sync.cjs');
const folder = fs.mkdtempSync(p.join(os.tmpdir(), 'sync-test-')),
  origin = p.join(folder, 'remote.git');
cp.execFileSync('git', ['init', '-q', '--bare', origin]);
function device(n) {
  const base = p.join(folder, n),
    project = p.join(base, 'Projecten', id);
  fs.mkdirSync(project, { recursive: true });
  const data = {},
    jobs = [{ id, project, state: 'Klaar' }];
  const sync = create({
    origin,
    base,
    dir: base,
    jobs,
    running: new Map(),
    allJobs: () => jobs,
    save() {},
    projects: { state: () => ({ waiting: [] }) },
    vault: { read: (k) => data[k], write: (k, v) => (data[k] = v) },
  });
  return {
    project,
    jobs,
    call: sync.action,
    write: (s) => fs.writeFileSync(p.join(project, 'app.js'), s),
    read: () => fs.readFileSync(p.join(project, 'app.js'), 'utf8'),
  };
}
require('node:test')('Two devices, encrypted history, wrong key and divergent files', async () => {
  const a = device('a'),
    b = device('b');
  a.write('first');
  fs.writeFileSync(p.join(a.project, 'secret.js'), 'secret');
  a.jobs.unshift({
    id: randomUUID(),
    rootId: id,
    created: 1,
    task: 'test AQ.' + 'a'.repeat(50),
    state: 'Klaar',
    team: [{ result: 'done' }],
  });
  const first = await a.call('devicePair', 'new');
  assert.equal(first.enabled, true, first.message);
  const key = await a.call('deviceCode');
  assert.equal((await b.call('devicePair', 'x'.repeat(43))).enabled, false);
  const result = await b.call('devicePair', key);
  assert.equal(result.enabled, true, result.message);
  assert.equal(b.read(), 'first');
  assert(!fs.existsSync(p.join(b.project, 'secret.js')));
  assert.equal(b.jobs.length, 2);
  assert(!b.jobs[0].task.includes('AQ.'));
  b.write('second');
  await b.call('deviceNow');
  await a.call('deviceNow');
  assert.equal(a.read(), 'second');
  a.write('third');
  b.write('fourth');
  await a.call('deviceNow');
  assert.deepEqual((await b.call('deviceNow')).conflicts, ['app.js']);
  assert.equal(b.read(), 'fourth');
  assert.equal((await b.call('devicePause')).enabled, false);
});
