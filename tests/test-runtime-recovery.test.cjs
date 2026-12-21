const test = require('node:test'),
  assert = require('node:assert/strict');
const { diagnose } = require('../src/projects/panel-check.cjs');
test('Een verworpen eerste CSS-match wordt na meting vervangen zonder bewijs toe te kennen', async () => {
  const step = {
    failedProbe: { proposal: 'app.css #sidePanel width css.match(', message: 'Assertion line 22' },
    evidence: {},
  };
  const rows = [390, 900, 901, 1440].map((width) => ({
    width,
    grid: 'grid',
    columns: width <= 900 ? 1 : 2,
    track: 300,
    size: 290,
    margin: 10,
    box: 'border-box',
    border: '1px',
  }));
  const run = () =>
    diagnose(
      step,
      () => '',
      new AbortController().signal,
      async () => rows,
    );
  rows[2].size = 145;
  assert.match(await run(), /failed/);
  assert.ok(step.failedProbe);
  rows[2].size = 290;
  assert.match(await run(), /fits/);
  assert.equal(step.failedProbe, undefined);
  assert.deepEqual(step.evidence, {});
});
test('Ontbrekende browser en annuleren behouden de fout', async () => {
  const step = {
    failedProbe: { proposal: 'app.css #sidePanel width css.match(', message: 'Assertion' },
  };
  const ctrl = new AbortController();
  const run = () =>
    diagnose(
      step,
      () => '',
      ctrl.signal,
      async () => {
        throw Error();
      },
    );
  assert.match(await run(), /unavailable/);
  ctrl.abort();
  await assert.rejects(run(), { name: 'AbortError' });
  assert.ok(step.failedProbe);
});
