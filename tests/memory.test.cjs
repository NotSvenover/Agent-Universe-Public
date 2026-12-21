const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const chat = require('../src/chat/chat.cjs');
const { create, passages, relevant } = require('../src/memory/memory.cjs');

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-memory-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function turn(id, task, text, rootId, created = 200) {
  return {
    id,
    task,
    rootId,
    created,
    state: 'Klaar',
    team: [{ stage: 0, name: 'Analist', result: text, state: 'Klaar', role: 'Zoek uit' }],
  };
}
function setup(t) {
  const dir = temp(t),
    m = create(dir);
  const jobs = [turn('r', 'Maak een app', 'Gereed'), turn('b', 'Ander project', 'Klaar')];
  const act = (action, key, value, root = 'r') =>
    m.action(jobs, { id: root, key, memory: { action, value } });
  const add = (task, id = 'r', pin = false) =>
    m.action(jobs, { id, task, memory: { action: 'add', type: 'Feit', pin } });
  const ask = (task, id = 'r') => m.action(jobs, { id, task, memory: { action: 'preview' } });
  return { dir, m, jobs, act, add, ask };
}

test('no invented rows, missing projects and incomplete agents are not indexed', (t) => {
  const { m, jobs } = setup(t);
  jobs.push(
    { ...turn('empty', 'Placeholder', ''), empty: true },
    turn('x', 'A secret question', 'A secret response', 'removed'),
  );
  jobs[0].team.push({ state: 'Fout', result: 'error' }, { state: 'Bezig', result: 'partial' });
  const view = m.view(jobs);
  assert.deepEqual(view.rows, []);
  jobs.push(turn('answer', 'Welke taal?', 'De programmeertaal van dit project is Python.'));
  assert.deepEqual(
    m.view(jobs).rows.map((r) => r.text),
    ['De programmeertaal van dit project is Python.'],
  );
  assert.deepEqual(m.view([]).rows, []);
});

test('old project context is found beyond the history window, without resurfacing another project', (t) => {
  const { m, jobs, ask } = setup(t);
  jobs.unshift(turn('color', 'Mijn oude voorkeur', 'Ondertiteling in papajapaars', 'r', 201));
  jobs.unshift(turn('other', 'Mijn andere voorkeur', 'Ondertiteling in granietgrijs', 'b', 202));
  for (let i = 0; i < 18; i++)
    jobs.unshift(turn('q' + i, 'Een losse vraag ' + i, 'Niets te melden', 'r', 250 + i));
  const question = 'Welke kleur hebben de captions?';
  const j = turn('latest', question, '', 'r', 400);
  const short = chat.recent(jobs, j, true);
  assert.doesNotMatch(short.history, /papajapaars/);
  const preview = ask(question);
  assert.match(JSON.stringify(preview), /papajapaars/);
  assert.deepEqual(m.view(jobs).links, []);
  jobs.unshift(j);
  const hit = m.recall(jobs, j, short.history, true);
  assert.match(hit, /papajapaars/);
  assert.doesNotMatch(hit, /granietgrijs/);
  assert.equal(m.recall(jobs, j, short.history, true), hit);
  const after = m.view(jobs);
  assert.equal(after.rows.find((r) => r.turn === 'color' && r.type === 'Resultaat').used, 1);
  assert.equal(after.links.length, 1);
  assert.equal(after.links[0].turn, j.id);
  assert.equal(after.links[0].from[0], preview[0].key);
  assert.equal(m.recall(jobs, { ...j, canva: true }, '', false), '');
  assert.equal(m.recall(jobs, { ...j, task: 'hemellichamen' }, '', false), '');
});

test('reviewing any part affects the whole result and is reversible, with stable ids after restart', (t) => {
  const { m, jobs, act, dir, ask } = setup(t);
  jobs.unshift(
    turn(
      'prior',
      'Keuze',
      'De omgeving gebruikt een uniekevoorkeur voor vormgeving. De standaardkleur van de knop is groen.',
      'r',
    ),
  );
  const rows = m.view(jobs).rows.filter((r) => r.turn === 'prior' && r.slot === 0);
  assert.ok(rows.length > 1);
  const key = rows[0].key;
  act('review', key, 'good');
  assert.ok(
    create(dir)
      .view(jobs)
      .rows.filter((r) => r.source === rows[0].source)
      .every((r) => r.review === 'good'),
  );
  act('review', key, 'fix');
  assert.equal(ask('uniekevoorkeur').length, 0);
  act('review', key, '');
  assert.equal(m.view(jobs).rows.find((r) => r.key === key).review, '');
  assert.throws(() => act('review', key, 'good', 'b'));
  assert.throws(() => act('delete', key));
  assert.equal(jobs[0].task, 'Keuze');
});

test('pin, hide, restore, disable and delete notes without touching the source chat', (t) => {
  const { m, add, ask, act, jobs, dir } = setup(t);
  const before = JSON.stringify(jobs);
  const key = add('Eigen voorkeur: lichtgrijze knoppen');
  assert.equal(ask('bioscoopfilms').length, 0);
  act('pinned', key, true);
  assert.equal(ask('bioscoopfilms')[0].key, key);
  assert.deepEqual(ask('knoppen', 'b'), []);
  act('hidden', key, true);
  assert.deepEqual(ask('knoppen'), []);
  act('hidden', key, false);
  assert.equal(ask('knoppen')[0].key, key);
  act('enable', null, false);
  assert.deepEqual(ask('knoppen'), []);
  assert.deepEqual(create(dir).view(jobs).disabled, ['r']);
  act('enable', null, true);
  assert.equal(ask('knoppen').length, 1);
  assert.equal(
    m.view(jobs.slice(1)).rows.some((r) => r.key === key),
    false,
  );
  assert.throws(() => m.action(jobs.slice(1), { id: 'r', key, memory: { action: 'delete' } }));
  act('delete', key);
  assert.equal(
    create(dir)
      .view(jobs)
      .rows.some((r) => r.key === key),
    false,
  );
  assert.equal(JSON.stringify(jobs), before);
  assert.doesNotMatch(
    fs.readFileSync(path.join(dir, 'brain-memory.json'), 'utf8'),
    /lichtgrijze|Maak een app/,
  );
});

test('memory crops long notes around matching text, excludes secrets and bounds per-query context', (t) => {
  const { m, add, jobs, ask } = setup(t);
  assert.throws(() => add('api_key = xxxxxxxxxxxxxxxxxxxxxxx'));
  assert.throws(() => add('a'.repeat(1601)));
  assert.throws(() => add('   '));
  jobs.push(
    turn('redact', 'wachtwoord: not-for-sharing', 'http://127.0.0.1:4333/privateaddress', 'r'),
  );
  assert.doesNotMatch(JSON.stringify(m.view(jobs)), /not-for-sharing|privateaddress/);
  add('vlaggen '.repeat(120) + 'de sleutelbloem staat links');
  assert.match(ask('sleutelbloem')[0].text, /sleutelbloem/);
  for (let i = 0; i < 9; i++) add('bonenstaak ' + i);
  assert.equal(ask('bonenstaak').length, 2);
  const j = turn('ask', 'bonenstaak', '', 'r', Date.now() + 1);
  assert.equal(JSON.parse(m.recall(jobs, j, '', false).split('\n').at(-1)).length, 4);
  assert.equal(
    relevant(
      [
        { text: 'Aap', source: '1' },
        { text: 'Aap', source: '2' },
      ],
      'aap',
    ).length,
    1,
  );
  assert.ok(passages('abc '.repeat(500)).every((s) => s.length <= 720 && s.trim().length));
});

test('photos stay out of JSON and model input, and only visible project images may be loaded', (t) => {
  const { m, jobs, ask, act } = setup(t);
  const photo = Buffer.from('ffd8ffe000104a4649460001ffd9', 'hex').toString('base64');
  const add = (photo) =>
    m.action(jobs, {
      id: 'r',
      task: 'Bloemen bij zonsondergang',
      memory: { action: 'add', type: 'Afbeelding', photo },
    });
  assert.throws(() => add('not-an-image'));
  const key = add(photo);
  assert.equal(m.image(jobs, key).toString('base64'), photo);
  assert.throws(() => m.image(jobs.slice(1), key));
  assert.ok(!JSON.stringify(m.view(jobs)).includes(photo));
  assert.ok(!JSON.stringify(ask('bloemen')).includes(photo));
  act('delete', key);
  assert.throws(() => m.image(jobs, key));
});

test('damaged metadata cannot silently overwrite notes or break the ordinary chat', (t) => {
  const dir = temp(t),
    file = path.join(dir, 'brain-memory.json');
  fs.writeFileSync(file, 'not JSON');
  const m = create(dir),
    jobs = [turn('r', 'Help', 'De projectkleur is blauw.')];
  assert.equal(m.view(jobs).error, true);
  assert.deepEqual(
    m.view(jobs).rows.map((r) => r.text),
    ['De projectkleur is blauw.'],
  );
  assert.equal(m.recall(jobs, turn('n', 'vraag', '', 'r'), '', true), '');
  assert.throws(() =>
    m.action(jobs, { id: 'r', task: 'test', memory: { action: 'add', type: 'Feit' } }),
  );
  assert.equal(fs.readFileSync(file, 'utf8'), 'not JSON');
});

test('Alleen feitelijke kernpunten uit de definitieve reactie, geen vraag, beleefdheden of tussenwerk', (t) => {
  const { m, jobs } = setup(t);
  const answer = turn(
    'a',
    'De geheime testzin is zeegroen.',
    'Goede vraag!\nDe geheime testzin is zeegroen.\nWaar staat het bestand?\nDe standaardkleur is paars.\nMisschien is de knop rood.\nDe versie staat in app.js.\nDe API gebruikt een korte time-out.\nDe uitleg is langer dan nodig.\nLaat het weten!',
    'r',
  );
  answer.team.unshift({
    name: 'Tester',
    result: 'De tussenstap gebruikt een blauwe knop.',
    state: 'Klaar',
  });
  jobs.unshift(answer, {
    ...turn('x', 'Verander het', 'De code gebruikt een tussenresultaat.', 'r'),
    state: 'Bezig',
  });
  const v = m.view(jobs).rows;
  assert.ok(v.length > 0 && v.length <= 3);
  assert.ok(
    v.every(
      (r) => r.type === 'Resultaat' && r.slot === 1 && r.turn === 'a' && !r.text.includes('?'),
    ),
  );
  assert.doesNotMatch(
    JSON.stringify(v),
    /zeegroen|tussenstap|tussenresultaat|Misschien|Laat het weten/,
  );
  assert.match(JSON.stringify(v), /standaardkleur/);
  assert.doesNotMatch(JSON.stringify(m.view(jobs)), /Verander het/);
});
test('Dubbele kernpunten worden per project samengevoegd en codeblokken worden niet geïndexeerd', (t) => {
  const { m, jobs } = setup(t);
  const s = 'De standaardsnelheid is twintig meter per seconde.';
  jobs.unshift(
    turn(
      'a',
      'Een vraag',
      s + '\n\x60\x60\x60js\nconst text = "Deze waarde is intern."\n\x60\x60\x60',
      'r',
    ),
    turn('b2', 'Een andere vraag', s, 'r'),
    turn('c', 'Derde vraag', s, 'b'),
  );
  const v = m.view(jobs).rows;
  assert.equal(v.length, 2);
  assert.equal(new Set(v.map((r) => r.root)).size, 2);
  assert.ok(v.every((r) => r.text === s));
});
test('Tijdelijk teruglezen beperkt zich tot drie afgeronde beurten uit dit project', (t) => {
  const { dir, m, jobs } = setup(t);
  jobs[0] = turn('r', 'Oude vraag 1234 over het logo?', 'Logokleur: paars.');
  jobs[0].team.unshift({
    state: 'Klaar',
    name: 'Adviseur',
    result: 'Dit tussenantwoord was slechts een suggestie.',
  });
  jobs.push(
    turn('one', 'Tweede vraag over water?', 'Water kookt bij 100 °C op zeeniveau.', 'r', 201),
  );
  jobs.push(turn('three', 'Derde vraag?', 'De zon is een ster.', 'r', 202));
  jobs.push(turn('four', 'Vierde vraag?', 'De maan draait om de aarde.', 'r', 203));
  jobs.unshift({
    ...turn('unfinished', 'Onafgerond?', 'Geen compleet antwoord.', 'r', 204),
    state: 'Bezig',
  });
  jobs.unshift(turn('no', 'Andere chat?', 'Dat hoort niet bij dit project.', 'b', 205));
  const current = turn('latest', 'Welke logokleur had je gekozen?', '', 'r', 206);
  const recent = chat.recent(jobs, current, true);
  assert.match(recent.history, /Tweede vraag.*\n/);
  assert.match(recent.history, /Derde vraag/);
  assert.match(recent.history, /Vierde vraag/);
  assert.doesNotMatch(recent.history, /Onafgerond|Oude vraag|tussenantwoord|Andere chat/);
  const hit = m.recall(jobs, current, recent.history, true);
  assert.match(hit, /Logokleur: paars/);
  assert.doesNotMatch(hit, /1234|vraag|tussenantwoord/);
  const local = fs.readFileSync(path.join(dir, 'brain-memory.json'), 'utf8');
  assert.doesNotMatch(local, /vraag|paars|zon|tussenantwoord|1234/);
  assert.equal(jobs.find((j) => j.id === 'r').task, 'Oude vraag 1234 over het logo?');
});
test('Het geheugen negeert terugvragen zonder vraagteken, herhalingen, privégegevens en procesmeldingen', (t) => {
  const { m, jobs } = setup(t);
  jobs.unshift(
    turn(
      'test',
      'Welke kleur past bij mijn logo?',
      [
        'Je vroeg waarom het logo rood is.',
        'Waar staat het groene logo',
        'Je wilt dat de knop altijd blauw is.',
        'De gebruiker vroeg naar een wit logo.',
        '“De blauwe knop is klaar.”',
        'Het wachtwoord: "this-is-an-example" is bekend.',
        'De vorige versie staat in je lokale back-ups.',
        'De standaardkleur van het logo is paars.',
      ].join('\n'),
      'r',
    ),
  );
  assert.deepEqual(
    m.view(jobs).rows.map((r) => r.text),
    ['De standaardkleur van het logo is paars.'],
  );
});
test('display preferences survive port changes and only accept recognized booleans', (t) => {
  const dir = temp(t),
    m = create(dir);
  const set = (name, value) => m.action([], { memory: { action: 'display', name, value } });
  set('motion', false);
  set('dock', true);
  assert.throws(() => set('__proto__', true));
  assert.throws(() => set('labels', 'true'));
  assert.deepEqual(create(dir).view([]).prefs, { motion: false, dock: true });
  assert.equal(fs.existsSync(path.join(dir, 'brain-memory.json')), false);
});
test('Oudere projectkennis is vindbaar bij spelfouten, samenstellingen en andere bewoording', (t) => {
  const { m, jobs } = setup(t);
  jobs.push(
    turn('style', 'Stel de opmaak in.', 'De ondertitelingskleur is papajapaars.', 'r', 201),
  );
  jobs.push(
    turn(
      'file',
      'Maak een reservekopie.',
      'De reservekopie staat in de lokale projectmap.',
      'r',
      202,
    ),
  );
  const recall = (q, h = '') => m.recall(jobs, turn('next', q, '', 'r', 501), h, true);
  assert.match(recall('Which colour do the captions use?'), /papajapaars/);
  assert.match(
    recall('Hoe zat het ook al weer met die reservekopiee die ik vanochtend bedoelde'),
    /projectmap/,
  );
  assert.match(
    recall(
      'Maak hem donkerder.',
      'Gebruiker: Hoe zit het met die gegevens?\nAntwoord: De captions zijn geselecteerd.',
    ),
    /papajapaars/,
  );
  assert.equal(recall('Welke bloem bloeit in augustus?'), '');
});
test('Een herzien projectgegeven vervangt de vorige waarde bij terughalen en laat de bron intact', (t) => {
  const { m, jobs } = setup(t);
  jobs.push(turn('old', 'Test', 'De standaardkleur van de ondertiteling is paars.', 'r', 201));
  jobs.push(turn('new', 'Test', 'De standaardkleur van de ondertiteling is geel.', 'r', 301));
  const q = turn('latest', 'Welke kleur hebben de captions?', '', 'r', 501);
  const hit = m.recall(jobs, q, '', true);
  assert.match(hit, /geel/);
  assert.doesNotMatch(hit, /paars/);
  assert.equal(m.view(jobs).rows.length, 2);
  const older = m.recall(
    jobs,
    { ...q, task: 'Vergelijk de oude kleur van de captions met de huidige.' },
    '',
    true,
  );
  assert.match(older, /paars/);
  assert.match(older, /geel/);
});

test('Belangrijke bevindingen blijven bij hun agent, maximaal twee, zonder herhaling of vraag', (t) => {
  const { m, jobs } = setup(t);
  const j = turn('test', 'Hoe maak ik een film?', 'De video gebruikt een verticaal formaat.', 'r');
  j.team.unshift(
    ...[
      'De oorzaak is een verkeerd ingesteld audiokanaal.',
      'De oorzaak is een verkeerd ingesteld audiokanaal.',
      'Misschien vereist deze camera een extra app.',
      'Hoe maak ik een film?',
      'De database vereist een unieke sleutel per video.',
      'De oplossing is een extra cachelaag.',
    ].map((result, i) => ({ name: 'Tester ' + i, result, state: 'Klaar' })),
  );
  jobs.unshift(j);
  const rows = m.view(jobs).rows.filter((r) => r.intermediate);
  assert.deepEqual(
    rows.map((r) => r.agent),
    ['Tester 0', 'Tester 4'],
  );
  assert.ok(rows.every((r) => !r.text.includes('?')));
});

test('Een actieve update ziet nieuwe leerbronnen maar geen latere chatberichten', (t) => {
  const rows = [];
  const m = create(temp(t), { rows: () => rows, match: () => rows.map((r) => r.key) });
  const j = { id: 'edit', rootId: 'r', task: 'Regression testing', created: 200, selfEdit: true };
  const list = [
    turn('r', 'App', 'Gereed'),
    turn(
      'later',
      'test',
      'Regression testing buiten de opdracht hoort hier nooit thuis.',
      'r',
      300,
    ),
  ];
  const read = () => m.recall(list, j, '', true, true);
  assert.equal(read(), '');
  rows.push({
    key: 'source',
    at: Date.now(),
    type: 'Bron',
    model: 'Jest',
    agent: 'Tester',
    root: '@knowledge',
    text: 'Regression testing prevents repeated failures.',
  });
  m.changed();
  assert.equal(m.recall(list, j, '', true), '');
  assert.match(read(), /prevents repeated/);
  assert.doesNotMatch(read(), /buiten de opdracht/);
  rows[0].model = 'Wikipedia';
  rows[0].text = 'Testing is also a surname.';
  assert.equal(read(), '');
});

test('complex Aurental follow-up uses text terms from earlier turns in both memory modes', (t) => {
  const { m, jobs } = setup(t);
  jobs.unshift(turn('village', 'Ontwerp D', 'Aurental gebruikt bergpercelen voor skidorpen.', 'r', 201));
  const q = turn('later', 'Aurental ontwerp D. Hoe kan de speler extra grond kopen en dorpen en pistes bouwen zonder vast te lopen met te weinig budget? Geef 3 korte spelregels voor grond, bereikbaarheid en bouwkosten plus een UI-tip.', '', 'r', 400);
  jobs.unshift(q);
  for (const compact of [false, true]) {
    assert.match(m.recall(jobs, q, '', compact), /bergpercelen/);
  }
});
