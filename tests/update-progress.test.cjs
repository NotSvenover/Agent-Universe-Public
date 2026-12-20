const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const progress = require('../src/ai/update-progress.cjs');
const js = fs.readFileSync(path.join(__dirname, '../ui/app/app.js'), 'utf8');
const meter = vm.runInNewContext(
  js.slice(js.indexOf('function updateMeter('), js.indexOf('function progressClock(')) +
    ';updateMeter',
  { esc: String },
);
test('De balk volgt bewijs zonder pogingnummers of verouderde groepen mee te tellen', () => {
  const j = {
    selfEdit: true,
    state: 'Bezig',
    selfTask: '1. MEMORY SEARCH\n- a\n- b\n- c\n- d\n- e\n2. UI DESIGN\n- f',
    council: { steps: [{ attempts: 48, evidence: { 0: {}, 9: {} } }, { state: 'Open' }] },
  };
  assert.equal(meter({}), '');
  assert.equal(progress({ ...j, selfEdit: false }), null);
  j.updateProgress = progress(j);
  assert.deepEqual(j.updateProgress, { proven: 1, total: 3 });
  assert.match(meter(j), /33%/);
  j.council.steps[0].evidence[1] = {};
  j.updateProgress = progress(j);
  j.state = 'Fout';
  assert.match(meter(j), /67%.*value="2" max="3".*Gestopt bij fout/);
  j.updateProgress = { proven: 200, total: 201 };
  assert.match(meter(j), /99%/);
});
