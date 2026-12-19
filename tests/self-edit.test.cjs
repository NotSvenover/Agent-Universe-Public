const { requested, snapshot, validate } = require('../src/projects/self-edit.cjs');
const test = require('node:test'),
  assert = require('node:assert/strict');
test('Een losse vraag blijft een vraag en alleen getoonde Universe-code mag wijzigen', () => {
  assert.ok(requested('/universe verbeter de modellen'));
  assert.ok(requested('pas jezelf aan zodat mijn chat werkt'));
  assert.ok(!requested('Hoe gebruikt Universe zijn modellen?'));
  assert.ok(!requested('verander Universe niet'));
  const s = snapshot('src/chat/chat.cjs');
  validate(s.files, s);
  assert.throws(() => validate([{ name: 'data/private.txt', hash: null }], s));
  assert.throws(() => validate([{ ...s.files[0], hash: 'ander' }], s));
});

test('De invoer in losse chat geeft dezelfde keuze als de server', () => {
  const script = require('node:fs').readFileSync(
    require('../src/core/root.cjs') + '/ui/app/app.js',
    'utf8',
  );
  const expr = script
    .split('editingUniverse =')[1]
    .split('build = !studio')[0]
    .trim()
    .replace(/,$/, '');
  for (const task of [
    '/universe wijzig de chat',
    'Hoe werkt Universe?',
    'pas jezelf aan',
    'verbeter Universe',
    'ik wil dat je universe verandert',
  ]) {
    assert.equal(
      require('node:vm').runInNewContext(expr, {
        task,
        r: 'chat',
        threadJobs: () => [],
        window: { projectEdit: require('../src/chat/project-edit.cjs') },
        job: () => ({ standalone: true }),
        studio: null,
      }),
      requested(task),
    );
  }
});

test('Vervolg grijpt terug op eigen verzoek in dezelfde chat en negeert verkeerd bestand', () => {
  const { resolve } = require('../src/projects/self-edit.cjs');
  const original = 'zorg dat ik hem dan kan updaten met de update knop';
  const quote =
    'Het direct toepassen van de update-knop in src/ai/studio-policy.cjs voor AnimatedValueXY is onmogelijk.';
  const history = [
    {
      task: quote + ' in plaats van dit te vertellen moet je dit gewoon toepassen',
      standalone: true,
    },
    { task: 'doe dat\nAanvulling van de gebruiker\n' + quote, standalone: true },
    { task: original, standalone: true },
  ];
  assert.equal(resolve(quote + ' geef jezelf deze schrijftoegang', history), original);
  assert.equal(resolve('doe dat', history.slice(2)), original);
  assert.equal(resolve('doe dat', []), '');
  assert.equal(
    resolve('doe dat', [{ task: 'Hoe laat is het?', standalone: true }, ...history]),
    '',
  );
  assert.equal(resolve('doe dat niet', history), '');
  assert.equal(resolve('geef jezelf deze schrijftoegang', []), '');
  assert.deepEqual(
    snapshot(original).files.map((f) => f.name),
    ['ui/updates/update.js', 'src/core/program-updates.cjs'],
  );
});

test('Een vervolg mag een concrete zelfwijziging oppakken maar geen afgeronde actie herhalen', () => {
  const previous = { standalone: true, task: 'verbeter de chat van Universe' };
  assert.ok(requested('pas dit toe', [previous]));
  assert.ok(!requested('pas dit toe', [{ ...previous, selfEdit: true, state: 'Klaar' }]));
  assert.ok(!requested('doe dat', [{ ...previous, studio: {} }]));
  assert.ok(!requested('kan je uitleggen hoe Universe werkt?'));
});

test('Een waarschuwing met een pad beperkt een samengestelde opdracht niet', () => {
  const plan = require('../src/projects/self-plan.cjs');
  const task =
    '/universe Improve Universe\n1. SHARED MEMORY\nDo not assume src/ai/studio-policy.cjs is responsible.\n2. KNOWLEDGE COLLECTION\nExplore sources\n3. PROGRAM UPDATES\nDetect changes';
  assert.equal(plan.split(task).length, 3);
  const names = snapshot(task).files.map((f) => f.name);
  assert.ok(names.includes('src/memory/memory.cjs'));
  assert.ok(names.includes('src/learning/learning.cjs'));
  assert.ok(names.includes('src/core/program-updates.cjs'));
  assert.ok(!names.includes('src/ai/studio-policy.cjs'));
  assert.ok(!names.some((n) => /vault|secrets|node_modules/.test(n)));
});
