const test = require('node:test');
const assert = require('node:assert/strict');
const { questions, prepare, answer, waiting } = require('../src/chat/interview.cjs');
const ids = (task, rest = {}, prefs) => questions({ task, ...rest }, prefs).map((q) => q.id);

test('Vraag eerst wat een vage opdracht betekent, ook na spraakinvoer', () => {
  assert.deepEqual(ids('Fix dit.'), ['subject', 'result']);
  assert.ok(ids('die doet het niet', { project: 'x' }).includes('reproduce'));
  assert.ok(ids('Yo, maak het mooier', { project: 'x' }).includes('style'));
  assert.ok(ids('Ik bedoel eigenlijk die knop of zoiets').includes('meaning'));
  assert.ok(ids('Maak een game').includes('play'));
  assert.ok(ids('Maak een app').includes('platform'));
  assert.ok(ids('Wis het bestand en bewaar alle gegevens.').includes('keep'));
  assert.ok(ids('Maak een game of zoiets', { project: 'x' }).length <= 3);
});

test('Expliciet interview werkt ook bij concrete berichten en geeft geen onnodige herhaling', () => {
  assert.deepEqual(ids('Wat is een SQL database?'), []);
  assert.deepEqual(ids('Fix de crash in main.py als het invoerveld leeg is.', { edit: true }), []);
  assert.deepEqual(ids('Maak een racespel met een tijdlimiet in de browser.'), []);
  assert.deepEqual(ids('/onthoud de hoofdkleur is rood', {}, { interview: 'always' }), []);
  assert.ok(ids('/interview ik wil een puzzelspel').length >= 1);
  assert.ok(ids('Wat is een API?', {}, { interview: 'always' }).length >= 1);
  assert.deepEqual(
    ids('Maak een app', { interview: { answered: true }, interviewRequested: true }),
    [],
  );
  assert.ok(!ids('Hij werkt niet', { explicitAsk: true, project: 'x' }).includes('intent'));
});

test('Open interview doet nog geen modelaanroep en accepteert alleen complete, bruikbare antwoorden', () => {
  const j = { id: 'a', task: 'fix dit', edit: true, project: 'project' };
  assert.equal(prepare(j, { access: 'always' }), true);
  assert.equal(j.state, waiting);
  assert.deepEqual(
    j.team.map((t) => t.model),
    ['Universe'],
  );
  assert.throws(() => answer(j, { subject: 'De speler' }, true, {}), /alle vragen/);
  assert.throws(
    () => answer(j, { subject: 'password="supersecrettext"', result: 'anders' }, true, {}),
    /zonder inloggegevens/,
  );
  const inputs = { subject: 'De speler', result: 'Spring met de spatiebalk' };
  assert.throws(() => answer(j, inputs, false, { access: 'ask' }), /toestemming/);
  assert.throws(() => answer(j, inputs, true, { access: 'read' }), /toestemming/);
  const updated = answer(j, inputs, false, { access: 'always' });
  assert.equal(updated.state, 'Wacht');
  assert.match(updated.task, /Spring met de spatiebalk/);
  assert.equal(prepare(updated, { interview: 'always' }), false);
  assert.throws(() => answer(updated, inputs, true, {}), /niet meer open/);
});

test('Het antwoord bepaalt of het team gaat schrijven of alleen advies geeft', () => {
  const j = { id: 'a', task: 'Hij werkt niet.', project: 'project', edit: false };
  assert.equal(prepare(j, {}), true);
  const values = Object.fromEntries(
    j.interview.questions.map((q) => [q.id, 'Fout bij de zoekknop']),
  );
  assert.throws(() => answer(j, values, false, {}), /advies of bewerken/);
  values.intent = 'Alleen advies geven';
  assert.equal(answer(j, values, false, { access: 'read' }).edit, false);
  values.intent = 'Meteen bestanden aanpassen';
  assert.equal(answer(j, values, false, { access: 'always' }).edit, true);
  assert.throws(() => answer(j, values, false, { access: 'read' }));
});
