const APP_ROOT = require('../src/core/root.cjs');
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('fs'),
  p = require('path');
test('Universe stelt zonder project of Codex een lokale wijziging voor en bewaakt toepassing', async (t) => {
  const dir = fs.mkdtempSync(p.join(require('os').tmpdir(), 'universe-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(p.join(dir, 'src/projects'), { recursive: true });
  fs.mkdirSync(p.join(dir, 'src/core'), { recursive: true });
  fs.mkdirSync(p.join(dir, 'ui/app'), { recursive: true });
  for (const name of ['src/core/root.cjs', 'src/projects/workshop.cjs'])
    fs.copyFileSync(p.join(APP_ROOT, name), p.join(dir, name));
  const file = p.join(dir, 'ui/app/app.css'),
    original = '.a{color:red}\n.b{color:red}';
  fs.writeFileSync(file, original);
  const w = require(p.join(dir, 'src/projects/workshop.cjs'))({
    allJobs: () => [],
    dir,
    running: new Set(),
    localAI: {
      ready: (m) => m === 'Qwen Coder 7B',
      generate: async () => JSON.stringify({ find: 'color:red', replace: 'color:blue' }),
    },
    counters: { record: (m, f) => f(), applied: () => {} },
  });
  const id = '@universe',
    arg = {
      id,
      op: 'propose',
      key: 'ui/app/app.css',
      task: 'Change b',
      model: 'Qwen Coder 7B',
      items: 2,
    };
  await assert.rejects(w({ ...arg, key: '../index.html' }));
  const { key } = await w(arg);
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  fs.appendFileSync(file, ' ');
  await assert.rejects(w({ id, op: 'apply', key }));
  fs.writeFileSync(file, original);
  await w({ id, op: 'apply', key });
  assert.equal(fs.readFileSync(file, 'utf8'), original.replace('.b{color:red}', '.b{color:blue}'));
  assert.equal(fs.readFileSync(p.join(dir, 'local-backups', id, key, 'app.css'), 'utf8'), original);
});
