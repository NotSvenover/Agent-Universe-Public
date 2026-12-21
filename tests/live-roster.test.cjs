const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const name = 'ui/app/app.js';
const text = fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const panel = vm.runInNewContext(
  text.slice(text.indexOf('// Begin live agents'), text.indexOf('function limits(n)')) +
    '\nmissionPanel',
  { index: 0, esc: (x) => x.replaceAll('<', '&lt;') },
);
const team = [{ name: 'Developer', state: 'Bezig', model: 'A' }];
test('Live roster reports actual parallel roles, completion and skipped calls separately', () => {
  const workers = [
    { name: 'Tester', model: '<b>', state: 'Bezig' },
    { name: 'Architect', model: 'Gemini', state: 'Bezig' },
    { name: 'Backend', model: 'Qwen', state: 'Overgeslagen' },
  ];
  const job = { team, council: { workers }, state: 'Bezig' };
  const view = panel(job);
  assert.match(view, /2 bezig · 0 klaar · 1 overgeslagen/);
  assert.match(view, /Tester.*&lt;b>.*Architect.*Gemini.*Backend.*Qwen/);
  assert.doesNotMatch(view, /Developer/);
  workers[0].state = 'Klaar';
  assert.match(panel(job), /1 bezig · 1 klaar/);
  assert.match(panel({ ...job, state: 'Gepauzeerd' }), /0 bezig · 1 klaar/);
  assert.match(panel({ ...job, council: { workers: [] } }), /0 bezig · 0 klaar/);
  assert.match(panel({ team, state: 'Bezig' }), /1 bezig · 0 klaar.*Developer.*<small>A<\/small>/);
});
test('Live roster migration refuses unrelated baselines', () => {
  const edit = { name, text, hash: 'invalid' };
  assert.equal(
    require('../src/ai/progress-migration.cjs').mergeMeter(edit, { text, hash: 'new' }),
    false,
  );
  assert.equal(edit.text, text);
});
