const test = require('node:test');
const assert = require('node:assert/strict');
const fw = require('../src/ai/frameworks.cjs');
const lang = require('../src/ai/languages.cjs');
const council = require('../src/ai/council.cjs');
test('Alle profielen en aliassen zijn vindbaar en gedeelde taalnamen blijven uniek', () => {
  assert.equal(fw.profiles.size, 587);
  for (const [id, p] of fw.profiles) {
    for (const alias of [p.name, ...p.other]) assert.equal(fw.find(alias, true)[0], id, alias);
    assert.match(lang.duty(id), /projectversie/);
  }
  assert.equal(
    new Set([
      ...fw.profiles.keys(),
      ...Object.keys(require('../src/ai/language-catalog.cjs')).map(lang.role),
    ]).size,
    1248,
  );
  assert.equal(lang.team('Vue.js en Vue').filter(([r]) => r === 'Vue Developer').length, 1);
});
test('Angular en TypeScript delen het bestaande teambudget', () => {
  const inventory = { models: ['Gemini', 'Qwen 3 4B', 'Qwen Coder 7B'] };
  const { team } = council.organize(
    { task: 'Maak een Angular app met TypeScript', edit: true },
    inventory,
    { mode: 'all' },
  );
  assert.deepEqual(
    team.slice(0, 2).map((a) => a.name),
    ['Angular Developer', 'TypeScript Developer'],
  );
  assert.ok(team.every((a) => inventory.models.includes(a.model)));
  assert.equal(fw.find('Maak een AngularJS app')[0], 'AngularJS Developer');
  assert.equal(fw.find('Bouw een game in Unity')[0], 'Unity Developer');
  assert.equal(fw.find('Maak een app met React Native')[0], 'React Native Developer');
  assert.equal(fw.find('import {Component} from "@angular/core"')[0], 'Angular Developer');
  assert.equal(lang.team('Next.js')[1][0], 'TypeScript Developer');
  assert.deepEqual(
    lang.team('Maak een Unity game met C#').map(([id]) => id),
    ['Unity Developer', 'C# Developer'],
  );
  assert.deepEqual(fw.find('Vergelijk Angular en React', true), [
    'Angular Developer',
    'React Developer',
  ]);
});
test('Broncontext voorkomt verkeerde toewijzingen', () => {
  for (const t of [
    'loopback-redirect',
    'I react to the news',
    'spring over het hek',
    'WebGL stencil buffer',
    'a fresh idea',
    'recoil in a shooter',
  ])
    assert.equal(fw.owner({}, t), undefined, t);
  assert.equal(
    fw.owner(
      { url: 'https://nl.wikipedia.org/wiki/Django_(film)', title: 'Django (film)' },
      'Django is een spaghettiwestern.',
    ),
    undefined,
  );
  assert.equal(
    fw.owner(
      { url: 'https://raw.githubusercontent.com/facebook/react-native-website/main/docs/view.md' },
      'React component',
    ),
    'React Native Developer',
  );
  assert.equal(
    fw.owner(
      {
        url: 'https://raw.githubusercontent.com/python/cpython/main/Doc/library/unittest.rst',
        title: 'unittest',
      },
      'Inspired by JUnit',
    ),
    undefined,
  );
});
test('Bestaande taalpunten krijgen één eigenaar en dezelfde sleutel', (t) => {
  const fs = require('node:fs'),
    dir = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'universe-fw-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const m = require('../src/memory/memory.cjs').create(dir);
  const jobs = [
    {
      id: 'p',
      task: 'Hoe werkt de app?',
      state: 'Klaar',
      created: 200,
      team: [
        {
          stage: 0,
          name: 'TypeScript Developer',
          state: 'Klaar',
          role: 'Zoek uit',
          result: 'Angular componenten gebruiken dependency injection voor services.',
        },
      ],
    },
  ];
  const rows = m.view(jobs).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].agent, 'Angular Developer');
  assert.equal(rows[0].originalAgent, 'TypeScript Developer');
  assert.deepEqual(
    m.view(jobs).rows.map((r) => r.key),
    [rows[0].key],
  );
});

test('Spelfysica blijft gescheiden van Java Spring en React Recoil', () => {
  for (const t of [
    'Tween vs Spring',
    'Recoil in a game, from a gun',
    'Use a spring in the suspension.',
    'Gun Feel - Recoil, Spread, Bloom and Headshot Multipliers',
  ])
    assert.deepEqual(fw.find(t), []);
  assert.ok(fw.find('Gebruik Spring in Java').includes('Spring Framework Developer'));
  assert.ok(fw.find('Gebruik Recoil in React').includes('Recoil Developer'));
});
