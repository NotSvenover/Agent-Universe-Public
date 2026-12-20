const test = require('node:test');
const assert = require('node:assert/strict');
const l = require('../src/ai/languages.cjs');
const catalog = require('../src/ai/language-catalog.cjs');
test('Iedere taal heeft een herkenbaar profiel zonder extra model', () => {
  const roles = Object.keys(catalog).map((n) => l.role(n));
  assert.equal(new Set(roles).size, 669);
  for (const n of Object.keys(catalog)) assert.deepEqual(l.detect(n, true), [l.role(n)]);
  assert.deepEqual(
    l.team('Maak in Python en TypeScript een API').map(([id]) => id),
    ['Python Developer', 'TypeScript Developer'],
  );
  assert.match(l.team('Maak een spel', true)[0][1], /replicatie/);
  assert.deepEqual(
    l.detect('Ik wil even rust op example.com en https://github.com/app.py', true),
    [],
  );
  for (const n of ['C++', 'C#', 'Rust', 'Swift', 'R', 'C', 'Go', 'Dart'])
    assert.equal(l.detect('Schrijf code in ' + n, true)[0], l.role(n));
  assert.equal(l.detect('Bewerk src/game.luau')[0], 'Luau Developer');
});
test('Oude kennis krijgt één eigenaar met dezelfde sleutel en herkomst', (t) => {
  const fs = require('node:fs'),
    dir = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'universe-langs-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const m = require('../src/memory/memory.cjs').create(dir);
  const jobs = [
    {
      id: 'p',
      task: 'Welke talen?',
      state: 'Klaar',
      created: 200,
      team: [
        {
          stage: 0,
          name: 'Developer',
          state: 'Klaar',
          role: 'Zoek uit',
          result: 'Python gebruikt iterators en JavaScript gebruikt promises.',
        },
      ],
    },
  ];
  const rows = m.view(jobs).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].agent, 'Python Developer');
  assert.equal(rows[0].originalAgent, 'Developer');
  assert.deepEqual(
    m.view(jobs).rows.map((r) => r.key),
    [rows[0].key],
  );
});

test('Luau remains independent of Studio while supporting Roblox projects', async () => {
  for (const t of ['Luau', 'Maak een Luau module zonder Roblox', 'Bewerk lib/math.luau']) {
    const [[role, duty]] = l.team(t);
    assert.equal(role, 'Luau Developer');
    assert.match(duty, /generics/);
    assert.doesNotMatch(duty, /Roblox|replicatie/);
    assert.equal(l.robloxContext(t), false);
  }
  assert.match(l.team('Schrijf Luau voor Roblox')[0][1], /replicatie/);
  const focus = require('../src/learning/learning-topics.cjs');
  const found = await focus.plan(['Luau'], [], new AbortController().signal, async () => {
    throw Error('offline');
  });
  assert.ok(found.queue.some((item) => item.url.includes('luau.org')));
  assert.ok(!found.queue.some((item) => item.url.includes('roblox.com')));
});
