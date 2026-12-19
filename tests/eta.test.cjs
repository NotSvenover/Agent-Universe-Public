const test = require('node:test'),
  assert = require('node:assert/strict');
const eta = require('../src/usage/eta.cjs');
const row = (model, stage = 1, state = 'Wacht') => ({
  model,
  stage,
  state,
  name: stage === 1 ? 'Analist' : 'Manager',
});
function job(models = ['Gemini'], lanes = 1) {
  return {
    id: 'run',
    task: 'Hoe werkt dit?',
    created: 1000,
    state: 'Bezig',
    council: { prepared: true, localLanes: lanes },
    team: models.map((m) => row(m)),
  };
}
const sample = (ms, id, model = 'Gemini') => ({
  ...job(),
  id,
  state: 'Klaar',
  team: [{ ...row(model, 1, 'Klaar'), start: 100, end: 100 + ms }],
});
const time = (j) => eta.estimate(j, [], 1500).left[1];
test('Drie aparte wachtrijen lopen parallel. De eindredactie begint pas na de traagste', () => {
  const local = time(job(['Qwen 3 4B']));
  const cloud = time(job(['Gemini']));
  const codex = time(job(['gpt-a']));
  const j = job(['Qwen 3 4B', 'Qwen 3 4B', 'Gemini', 'gpt-a'], 2);
  assert.equal(time(j), Math.max(local, cloud, codex));
  j.council.localLanes = 1;
  assert.equal(time(j), Math.max(2 * local, cloud, codex));
  const leader = row('Gemini', 2);
  j.team.push(leader);
  assert.equal(time(j), 2 * local + time({ ...job(), team: [leader] }));
  assert.equal(time(job(Array(4).fill('gpt-a'))), 2 * codex);
  assert.equal(time(job(Array(5).fill('Gemini'))), 2 * cloud);
});
test('Geobserveerde tijden per model passen de raming aan, uitschieters en fouten domineren niet', () => {
  const j = job(),
    history = [
      ...Array.from({ length: 10 }, (_, i) => sample(3000, i)),
      sample(3000000, 'slow'),
      { ...sample(320000, 'fail'), state: 'Fout' },
    ];
  for (let i = 0; i < 20; i++) history.push(sample(28000, 'extern' + i, 'GitHub Copilot'));
  const m = eta.estimate(j, history, 1600);
  assert.equal(m.trained, 1);
  assert.ok(m.left[1] < 5500 && m.left[0] > 1000);
  assert.ok(eta.estimate(job(['GitHub Copilot']), history).left[1] > 25000);
  assert.equal(eta.estimate(j, history.slice(0, 2)).trained, 0);
});
test('Werkelijke looptijd sluit pauzes en interviews uit en bevriest na afronding', () => {
  const j = job();
  j.state = 'Wacht op jou';
  assert.equal(eta.elapsed(j, 40000), 0);
  j.state = 'Bezig';
  eta.begin(j, 60000);
  assert.equal(eta.elapsed(j, 70000), 10000);
  eta.finish(j, 72000);
  j.state = 'Gepauzeerd';
  assert.equal(eta.estimate(j, [], 140000).elapsed, 12000);
  j.state = 'Bezig';
  eta.begin(j, 150000);
  eta.finish(j, 156000);
  j.state = 'Klaar';
  assert.equal(eta.estimate(j, [], 500000).total, '00:18');
});
test('Een uitgelopen model meldt nog werk, geen nul en geen negatieve duur', () => {
  const j = job();
  j.team[0].state = 'Bezig';
  j.team[0].start = 1000;
  const m = eta.estimate(j, [], 35000);
  assert.match(m.note, /loopt uit/);
  assert.ok(m.left[0] > 0 && m.left[1] > m.left[0]);
  assert.match(m.rest, /s/);
  j.team[0].state = 'Overgeslagen';
  assert.deepEqual(eta.estimate(j, [], 40000).left, [0, 0]);
});
test('Grotere wijziging duurt langer dan een chat, oude missies blijven leesbaar', () => {
  const j = { ...job(), team: [row('gpt-x', 2)] };
  const edit = { ...j, edit: true, task: 'a'.repeat(2500), files: ['test.js'] };
  assert.ok(time(edit) > time(j));
  delete edit.council;
  assert.ok(Number.isFinite(time(edit)));
  assert.equal(eta.duration(3620000), '1:00:20');
});
test('Bij een eerste opdracht gebruiken resterende adviseurs het gemeten tempo van hun team', () => {
  const j = job(['Gemini', 'Gemini 3 Flash Preview', 'Gemini 3.6 Flash']);
  const base = time(job());
  for (const a of j.team.slice(0, 2)) Object.assign(a, { state: 'Klaar', start: 1000, end: 2200 });
  assert.ok(time(j) < base);
  assert.match(eta.estimate(j, [], 2300).note, /snelheid/);
});
