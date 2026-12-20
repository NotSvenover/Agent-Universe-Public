const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const src = fs.readFileSync(path.join(__dirname, '../ui/brain/memory.js'), 'utf8');
const signal = vm.runInNewContext(
  '(' + src.slice(src.indexOf('function chatSignal('), src.indexOf('const roundViewer')) + ')',
);

test('brain shows the actual connection check and only active agents before their first memory', () => {
  const turn = {
    id: 'task',
    state: 'Bezig',
    council: { phase: 'Verbindingen controleren' },
    team: [{ name: 'Manager', model: 'Universe', stage: 0, state: 'Wacht' }],
  };
  assert.deepEqual([...signal([turn]).names], ['Manager']);
  turn.team = [
    { name: 'Tester', state: 'Bezig', model: 'A' },
    { name: 'Reviewer', state: 'Wacht', model: 'B' },
  ];
  assert.deepEqual([...signal([turn]).names], ['Tester']);
  turn.team[1].state = 'Bezig';
  assert.deepEqual([...signal([turn]).names], ['Tester', 'Reviewer']);
  turn.state = 'Gepauzeerd';
  assert.equal(signal([turn]).active.length, 0);
});

test('brain identifies a real handoff and a Studio decision without attributing failed calls', () => {
  const turn = {
    id: 'task',
    state: 'Bezig',
    team: [
      { name: 'Tester', state: 'Klaar', model: 'A', result: 'OK' },
      { name: 'Designer', state: 'Overgeslagen', model: 'C' },
      { name: 'Manager', state: 'Bezig', model: 'B', sources: ['A', 'C'] },
    ],
  };
  assert.equal(signal([turn]).details, 'Tester → Manager');
  assert.equal(signal([turn], { job: 'other' }).waiting, false);
  assert.equal(signal([turn], { job: 'task' }).waiting, true);
  turn.state = 'Klaar';
  assert.equal(signal([turn]).names.length, 0);
});

test('Specialisten tonen echte activiteit en overdracht in plaats van de coördinator', () => {
  const j = {
    state: 'Bezig',
    team: [{ name: 'Developer', state: 'Bezig' }],
    council: {
      workers: [
        { name: 'Backend', model: 'A', state: 'Bezig' },
        { name: 'Tester', model: 'B', state: 'Bezig' },
      ],
    },
  };
  assert.deepEqual([...signal([j]).names], ['Backend', 'Tester']);
  Object.assign(j.council.workers[1], { state: 'Klaar', result: 'test' });
  j.council.workers[0].sources = ['B'];
  assert.equal(signal([j]).details, 'Tester → Backend');
  j.state = 'Gepauzeerd';
  assert.equal(signal([j]).names.length, 0);
});
test('Een ingeklapte legenda laat de volledige breedte vrij voor alle vormen', () => {
  const code = fs.readFileSync(path.join(__dirname, '../ui/brain/scene.js'), 'utf8');
  const start = code.indexOf("const legend = document.querySelector('#atlasShell .amLegend')");
  const frame = code.slice(start, code.indexOf('const base = min(', start));
  for (const width of [390, 990, 1862]) {
    const state = {
      width,
      height: 1080,
      document: {
        querySelector: () => ({ offsetWidth: 0 }),
        getElementById: () => ({ hidden: true }),
      },
    };
    vm.runInNewContext(frame, state);
    assert.equal(state.centerX, width / 2);
    assert.equal(state.centerY, 540);
  }
});
