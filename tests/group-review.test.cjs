const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const review = require('../src/ai/group-review.cjs');
const check = require('../src/projects/self-check.cjs');
const targets = ['- first - second'];
function setup(t) {
  const dest = fs.mkdtempSync(path.join(require('os').tmpdir(), 'review-'));
  t.after(() => fs.rmSync(dest, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dest, 'tests'));
  fs.mkdirSync(path.join(dest, 'ui'));
  fs.writeFileSync(path.join(dest, 'ui/index.html'), '<form>test</form>');
  const filename = 'self-0-1.test.cjs',
    assertions = ['assert.equal(html.length,17)', "assert.ok(html.startsWith('<form>'))"];
  const code =
    "const assert=require('node:assert/strict');const html=require('node:fs').readFileSync('ui/index.html','utf8');require('node:test')('form',()=>{" +
    assertions.join(';') +
    '})';
  fs.writeFileSync(path.join(dest, 'tests', filename), code);
  const step = {
    itemChecks: {
      0: Object.fromEntries(assertions.map((assertion, k) => [k, { filename, assertion }])),
    },
    tests: 2,
  };
  const group = review.pending(step, targets)[0];
  return {
    dest,
    index: 0,
    step,
    group,
    signal: new AbortController().signal,
    runTest: check.runTests,
    ask: async () => ({ verified: true, safe: true, missing: '' }),
    body: '',
  };
}
test('Full item coverage reruns each saved file once and requires independent approval', async (t) => {
  const input = setup(t);
  let runs = 0;
  input.runTest = (...args) => {
    runs++;
    return check.runTests(...args);
  };
  assert.ok(await review.review(input));
  assert.equal(runs, 1);
  assert.equal(input.step.tests, 2);
  assert.equal(Object.keys(input.step.evidence[0].items).length, 2);
  assert.equal(review.pending(input.step, targets).length, 0);
});
test('Reject incomplete integration once and retry after new work', async (t) => {
  const input = setup(t);
  input.ask = async () => ({ verified: false, safe: true, missing: 'Check real rendering' });
  assert.equal(await review.review(input), false);
  assert.equal(input.step.evidence, undefined);
  assert.equal(review.pending(input.step, targets).length, 0);
  input.step.tests++;
  assert.equal(review.pending(input.step, targets).length, 1);
});
test('Failing tests never reach reviewer', async (t) => {
  const input = setup(t);
  fs.writeFileSync(path.join(input.dest, 'ui/index.html'), 'broken');
  input.ask = () => assert.fail();
  assert.equal(await review.review(input), false);
  assert.equal(input.step.evidence, undefined);
});
test('Meter migration retains preview edits and refuses overlaps and unknown versions', () => {
  const current = require('../src/projects/project-files.cjs').read(
    path.join(__dirname, '..'),
    'ui/app/app.js',
  );
  const base = current.text.replace(
    /^  \/\/ Begin item progress\r?\n[\s\S]*?^  \/\/ End item progress\r?\n/m,
    '',
  );
  const edit = {
    name: current.name,
    text: base + '\n// staged change',
    hash: require('node:crypto').createHash('sha256').update(base).digest('hex'),
  };
  const merge = require('../src/ai/progress-migration.cjs').mergeMeter;
  assert.equal(merge({ ...edit, hash: 'different' }, current), false);
  assert.equal(
    merge(
      {
        ...edit,
        text: edit.text.replace(
          'function updateMeter(j) {',
          'function updateMeter(j) { /* changed */',
        ),
      },
      current,
    ),
    false,
  );
  assert.equal(merge(edit, current), true);
  assert.equal(edit.text, current.text + '\n// staged change');
});

test('Reopen only a rejected item while keeping its sibling in the same file', async (t) => {
  const input = setup(t);
  input.ask = async () => ({
    verified: false,
    missing: 'Check submission',
    rejectedItems: [1, 44, '0'],
  });
  assert.equal(await review.review(input), false);
  assert.deepEqual(Object.keys(input.step.itemChecks[0]), ['0']);
  assert.equal(input.step.evidence, undefined);
  assert.equal(review.pending(input.step, targets).length, 0);
});
