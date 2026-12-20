const test = require('node:test'),
  assert = require('node:assert/strict');
const council = require('../src/ai/council.cjs');
const check = require('../src/projects/self-check.cjs');
test('Een opdracht zonder Codex kan geen Codex-leider of adviseur krijgen', () => {
  const j = { task: 'test', edit: true, withoutCodex: true };
  const x = council.organize(
    j,
    { models: ['gpt-6.3-astra', 'gpt-6.1-sol', 'Gemini', 'Qwen 3 4B'] },
    { mode: 'all', excluded: [] },
  );
  assert.ok(x.leaders.length);
  assert.equal(
    x.leaders.some((x) => x.startsWith('gpt-')),
    false,
  );
  assert.equal(
    x.team.some((x) => x.model.startsWith('gpt-')),
    false,
  );
});
test('Alleen gelezen regels mogen wijzigen en overlappende wijzigingen falen', () => {
  const path = 'src/a.cjs',
    files = new Map([[path, { name: path, text: 'const a=0;\nconst b=1;' }]]),
    shown = new Map([[path, new Set([1])]]);
  const e = { path, start: 1, end: 1, code: 'const a=3;' };
  assert.equal(check.patch(files, [e], shown)[0].text, 'const a=3;\nconst b=1;');
  assert.throws(() => check.patch(files, [e, e], shown));
  assert.throws(() => check.patch(files, [{ ...e, end: 2 }], shown));
  assert.throws(() => check.patch(files, [{ ...e, code: 'const =' }], shown), /a\.cjs:1/);
});
test('Een groen testresultaat zonder bewijs voor alle doelen blijft open', async (t) => {
  const fs = require('node:fs'),
    path = require('node:path');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'self-work-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  const j = {
    id: require('node:crypto').randomUUID(),
    task: '1. MEMORY SEARCH\nImprove memory\n2. UI DESIGN\nCheck layout',
    council: {},
    team: [{}],
    withoutCodex: true,
  };
  t.mock.method(check, 'runTests', async () => 3);
  const active = new AbortController();
  await assert.rejects(
    require('../src/ai/self-work.cjs').run({
      j,
      dir,
      models: ['Gemini', 'gpt-6.1-sol'],
      signal: active.signal,
      allowed: () => true,
      save() {},
      ask: async (m, s) => {
        assert.equal(m, 'Gemini');
        return s.startsWith('Independent')
          ? '{"verified":false,"safe":false,"missing":"missing behavior"}'
          : '{"edits":[],"remaining":"","test":"probe"}';
      },
    }),
    /0\/2/,
  );
  assert.equal(j.council.steps.length, 2);
  assert.ok(j.council.steps.every((s) => s.state === 'Open'));
});

test('Een positieve review zonder afzonderlijk bewijs sluit geen hele sectie', () => {
  const { requirements, evidenceFor, outstanding } = require('../src/ai/self-work.cjs');
  const groups = requirements('- storage\n- update\n- reuse\n- read\n- export');
  assert.equal(groups.length, 2);
  const a = 'assert.equal(result.saved, 4)',
    b = 'assert.equal(result.exported, 4)';
  const proof = {
    safe: true,
    verified: true,
    evidence: [
      { group: 0, assertion: a },
      { group: 1, assertion: a },
      { group: 1, assertion: b },
    ],
  };
  const partial = evidenceFor(groups, {}, proof, a, 'first');
  assert.equal(outstanding(groups, partial).length, 1);
  assert.equal(outstanding(groups, evidenceFor(groups, partial, proof, b, 'second')).length, 0);
  assert.deepEqual(evidenceFor(groups, {}, { ...proof, safe: false }, a, 'no'), {});
});

test('Hervatten haalt nieuw geheugen op voor iedere poging en beoordeling zonder Codex', async (t) => {
  const fs = require('node:fs'),
    path = require('node:path');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'step-recall-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const j = {
    id: require('node:crypto').randomUUID(),
    task: '1. MEMORY SEARCH\nImprove memory\n2. UI DESIGN\nCheck layout',
    council: {
      steps: [
        { title: 'MEMORY SEARCH', state: 'Open', attempts: 0 },
        { title: 'UI DESIGN', state: 'Bezig', attempts: 3, unproductive: 3 },
      ],
    },
    team: [{}],
    withoutCodex: true,
  };
  t.mock.method(check, 'runTests', async () => 1);
  let n = 0;
  const inputs = [],
    queries = [];
  await assert.rejects(
    require('../src/ai/self-work.cjs').run({
      j,
      dir,
      models: ['Gemini', 'gpt-6.1-sol'],
      signal: new AbortController().signal,
      allowed: () => true,
      save() {},
      recall: (q) => {
        queries.push(q);
        return 'learned-' + ++n;
      },
      ask: async (m, s) => {
        inputs.push([m, s]);
        return s.startsWith('Independent')
          ? '{"verified":false,"safe":false,"missing":"missing behavior"}'
          : '{"edits":[],"remaining":"","test":"probe"}';
      },
    }),
    /0\/2/,
  );
  assert.match(queries[0], /^UI DESIGN/);
  assert.match(queries[1], /^UI DESIGN/);
  assert.match(queries[2], /^MEMORY SEARCH/);
  assert.ok(inputs.length >= 4);
  for (const [i, [model, prompt]] of inputs.entries()) {
    assert.equal(model, 'Gemini');
    assert.ok(prompt.includes('learned-' + (i + 1) + '\n'));
  }
});

test('Compacte aanvragen behouden het relevante midden en exacte regelnummers', () => {
  const { context, compactPrompt } = require('../src/ai/self-work.cjs');
  const name = 'src/test.cjs';
  const lines = Array.from(
    { length: 4000 },
    (_, i) => 'const unrelated' + i + ' = "an implementation detail";',
  );
  lines[2000] = 'function calculateRegressionCoverage(){';
  const files = new Map([[name, { text: lines.join('\n') }]]);
  const part = { title: 'REGRESSION', goal: 'calculate regression coverage' };
  const x = context(files, [name], part, [], true);
  assert.ok(x.shown.get(name).has(2001));
  const prompt = compactPrompt(part, x.body, [name], '');
  assert.match(prompt, /2001: function calculateRegressionCoverage/);
  assert.ok(prompt.length < 8000);
  const requested = context(files, [name], part, [{ path: name, line: 3420 }], true);
  assert.ok(requested.shown.get(name).has(3420));
  assert.ok(!requested.shown.get(name).has(2001));
});

test('Een enkel JSON-resultaat na voortgangstekst blijft bruikbaar, dubbelzinnige antwoorden niet', () => {
  const { parse } = require('../src/ai/self-work.cjs');
  const proposal = { edits: [], test: 'assert.ok({x:"}"});', remaining: '' };
  assert.deepEqual(
    parse('Ik controleer.\n```json\n' + JSON.stringify(proposal) + '\n```'),
    proposal,
  );
  assert.equal(parse('Review\n{"verified":false,"safe":false}').safe, false);
  for (const body of [
    'verder kijken',
    '{"safe":false} {"safe":true}',
    '[{"safe":true}]',
    '{"edits":[',
    'test {"other":1}',
  ])
    assert.throws(() => parse(body));
});

for (const provider of ['Gemini', 'GitHub Copilot'])
  test('Codex en ' + provider + ' bereiden gelijktijdig voor met gescheiden tests', async (t) => {
    const fs = require('node:fs'),
      path = require('node:path');
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'parallel-work-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const j = {
      id: require('node:crypto').randomUUID(),
      task: '1. MEMORY SEARCH\nImprove memory\n2. UI DESIGN\nCheck layout',
      council: {},
      team: [{}],
      codexAssist: true,
    };
    let active = 0,
      peak = 0,
      running = 0;
    t.mock.method(check, 'runTests', async () => {
      assert.equal(running++, 0);
      await new Promise((r) => setImmediate(r));
      running--;
      return 1;
    });
    await assert.rejects(
      require('../src/ai/self-work.cjs').run({
        j,
        dir,
        models: ['gpt-6.3-astra', provider],
        signal: new AbortController().signal,
        allowed: () => true,
        save() {},
        ask: async (m, input) => {
          peak = Math.max(peak, ++active);
          await new Promise((r) => setImmediate(r));
          active--;
          return input.startsWith('Independent')
            ? '{"safe":false,"verified":false,"missing":"missing"}'
            : '{"edits":[],"remaining":"","test":"probe"}';
        },
      }),
      /0\/2/,
    );
    assert.equal(peak, 2);
    assert.ok(j.council.steps[0].prepared > 0);
    assert.equal(j.council.steps[0].preparedBy, provider);
  });
