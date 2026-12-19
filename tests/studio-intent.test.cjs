const assert = require('node:assert/strict');
const test = require('node:test');
const { propose, parse } = require('../src/ai/studio-plan.cjs');
const { intent } = require('../src/projects/studio-intent.cjs');
const { questions } = require('../src/chat/interview.cjs');

const action = '{"tool":"execute_luau","args":{"code":"return 1"}}';
const plan = '{"answer":"De wereld staat op alleen-lezen. Zal ik beginnen?"}';
const end = '{"done":true,"summary":"De brug staat in de wereld."}';
function tryTurn(task, replies, more = {}) {
  const calls = [];
  const result = propose({
    task,
    context: 'Workspace.Bridge',
    advice: 'Oud advies. Je mag hier alleen lezen.',
    signal: new AbortController().signal,
    phase() {},
    session: {
      tools: [
        {
          name: 'execute_luau',
          read: false,
          schema: { properties: { studio_id: {}, code: {} }, required: ['code'] },
        },
      ],
    },
    ask: async (prompt) => {
      calls.push(prompt);
      return replies.shift();
    },
    ...more,
  });
  return { calls, result };
}
test('Direct Studio requests and questions are kept separate', () => {
  for (const s of [
    'Bouw een nieuwe plaats',
    'Voeg een tweede brug toe.',
    'Kan je de toren maken?',
    'Ik wil dat je de winkel aanpast.',
    'Fix het checkpoint',
    'Voer een test uit',
    'Please create a sphere.',
    'Pas de kleuren aan. Verwijder niets anders.',
    'Zorg ervoor dat de deur werkt en maak hem blauw.',
    'Bouw een game waar een deelnemer niet kan vallen.',
  ])
    assert.equal(intent(s).work, true, s);
  for (const s of [
    'Hoe maak ik dat?',
    'Kan ik hier ook bouwen?',
    'Hoe werkt dat bouwen?',
    'Kun je uitleggen hoe je een huis bouwt?',
    'Maak alleen een plan voor de toren',
    'Maak geen blok',
    'Wat doet dit script?',
    'Geef advies. Bouw een brug.',
    'Bouw een toren, maar wijzig niets.',
    'Maak alvast een ontwerp. Nog niet uitvoeren.',
    'Welke toren staat hier?',
    'Leg uit: maak blokken.',
  ])
    assert.equal(intent(s).work, false, s);
  assert.equal(intent('Bouw een race. Na bevestiging loopt het duel door.').review, false);
  assert.equal(intent('Bouw een race pas na mijn bevestiging.').review, true);
  assert.deepEqual(
    intent('Bouw een race. Gebruik één kleine, controleerbare Studio-wijziging na mijn akkoord.'),
    { work: true, review: true, single: true },
  );
});

test('Text or a made-up completion never completes a build. One correction asks for an action.', async () => {
  for (const invalid of [plan, end, '{"answer":"Ik heb alles gemaakt."}']) {
    const { calls, result } = tryTurn('Bouw een brug', [invalid, action]);
    assert.equal((await result).tool, 'execute_luau');
    assert.equal(calls.length, 2);
    assert.match(calls[1], /Corrigeer het vorige/);
    await assert.rejects(tryTurn('Bouw een brug', [invalid, invalid]).result);
  }
  assert.equal(
    (await tryTurn('Bouw een brug', [end], { history: ['Geplaatst'] }).result).done,
    true,
  );
});
test('No write proposal escapes a plain question, even when the previous conversation suggested a write', async () => {
  await assert.rejects(tryTurn('Wat staat er in Studio?', [action, action]).result);
  const { result } = tryTurn('Wat staat er in Studio?', [action, '{"answer":"Een brug."}']);
  assert.deepEqual(await result, { answer: 'Een brug.' });
});

test('A long Studio brief keeps the objective, concrete constraints, available tools and feedback', async () => {
  const task =
    'Bouw een eiland met een haven. Gebruik één controleerbare wijziging.\n' +
    'Detail van de haven. '.repeat(1700) +
    '\nHoud de vuurtoren intact.';
  for (const compact of [false, true]) {
    const { calls, result } = tryTurn(task, [plan, action], { compact });
    assert.equal((await result).tool, 'execute_luau');
    const prompt = calls.at(-1);
    assert.match(prompt, /Bouw een eiland/);
    assert.match(prompt, /Houd de vuurtoren intact/);
    assert.match(prompt, /execute_luau/);
    assert.match(prompt, /één volledige wijziging/);
    if (compact) assert.ok(prompt.length <= 11500);
    else assert.ok(prompt.includes(task));
  }
});
test('A single, closed Luau block is parsed as an action, never a mixture of code and prose', async () => {
  const text = '```luau\nreturn 2\n```';
  assert.equal((await tryTurn('Voer een test uit', [text]).result).args.code, 'return 2');
  assert.throws(() => parse(text + ' extra', []));
  await assert.rejects(tryTurn('Wat is deze code?', [text, text]).result);
});

test('Detailed Studio instructions keep explicit interviews but do not conflate unrelated objects', () => {
  const j = {
    task: 'Bouw een toren. Verwijder de tijdelijke testblokken. Behoud de bestaande bomen.',
    studio: {},
    explicitAsk: true,
  };
  assert.equal(questions(j).length, 0);
  assert.equal(questions({ ...j, task: 'Verwijder het hek en behoud het hek.' })[0].id, 'keep');
  assert.ok(questions({ ...j, interviewRequested: true }).length);
});
