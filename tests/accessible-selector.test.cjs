const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const repair = require('../src/ai/repair-tests.cjs');
const check = require('../src/projects/self-check.cjs');
const probe = `const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync("ui/app/index.html","utf8");
require('node:test')('real thread',()=>{
const thread=html.match(/<div id="thread" hidden>(content)/);
assert.ok(thread);
assert.equal(html.split('id="thread"').length,2);
assert.equal(thread[1],"content");
});`;
const tag = '<div id="thread" hidden role="region" aria-labelledby="threadName">';
test('Generated probes retain all prior constraints and require the extra accessibility attributes', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'aria-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = 'self-0-1.test.cjs',
    full = path.join(dir, 'tests', file),
    html = path.join(dir, 'ui/app/index.html');
  fs.mkdirSync(path.dirname(html), { recursive: true });
  fs.mkdirSync(path.dirname(full));
  fs.writeFileSync(full, probe);
  fs.writeFileSync(html, tag + 'content</div>');
  const step = { repairs: [{ file, message: 'AssertionError' }] },
    signal = new AbortController().signal;
  await repair.refresh(dir, step, 0, new Map(), signal, check.runTests);
  assert.deepEqual(step.repairs, []);
  assert.equal(fs.readFileSync(full + '.before-aria', 'utf8'), probe);
  const fixed = fs.readFileSync(full, 'utf8');
  assert.equal(fixed, probe.replace('<div id="thread" hidden>', tag));
  for (const bad of [
    tag.replace(' hidden', ''),
    tag.replace('role', 'data-role'),
    tag + tag,
    '<div id="thread" hidden onclick="bad">',
  ]) {
    assert.equal(repair.accessibleSelector(probe, bad), probe);
    fs.writeFileSync(html, bad + 'content</div>');
    await assert.rejects(check.runTests(dir, signal, fixed), /AssertionError/);
  }
  assert.deepEqual(require('../src/projects/system-tests.cjs').dependencies(probe), [
    'ui/app/index.html',
  ]);
});
