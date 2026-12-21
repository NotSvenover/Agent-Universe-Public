const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const council = require('../src/ai/council.cjs'),
  fleet = require('../src/ai/fleet.cjs');
const models = [
  'gpt-6.2-sol',
  'gpt-6.1-sol',
  'gpt-6-luna',
  'Gemini',
  'GitHub Copilot',
  'Qwen 3 4B',
  'Gemma 3 4B',
];
function make(t, ask, settings = {}, remember = () => '') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'council-')),
    root = 'a'.repeat(36),
    prefs = fleet.createPreferences(dir);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const project = path.join(dir, 'Projecten', root);
  fs.mkdirSync(project, { recursive: true });
  const j = {
    id: 'b'.repeat(36),
    rootId: root,
    task: 'Geef de kleur van de mascotte.',
    project,
    created: Date.now(),
    ...settings,
  };
  const jobs = [j, { id: root, task: 'Kleurentest', project, state: 'Klaar', team: [] }];
  const meter = { get: () => ({ hold: false }), check: async () => ({ hold: false }) };
  const c = council.create({
    dir,
    allJobs: () => jobs,
    chat: require('../src/chat/chat.cjs'),
    fleet: { prefs, status: async () => ({ models }) },
    files: { pathFor: () => project },
    running: new Map(),
    save() {},
    checked: () => ask,
    meter,
    images: () => [],
    remember,
  });
  council.configure(j, prefs.read(root));
  return { j, c, prefs, dir, project };
}
test('Iedereen werkt op één vraag, alleen het eindantwoord krijgt de gezamenlijke input', async (t) => {
  let n = 0,
    peak = 0,
    seen = [];
  const { j, c } = make(t, async (m, p, s, dir, ro, plan, a) => {
    assert.ok(ro);
    seen.push(m);
    if (a.stage === 1) {
      peak = Math.max(peak, ++n);
      assert.doesNotMatch(p, /bijdrage van/);
      await new Promise((r) => setTimeout(r, 14));
      n--;
      if (m === 'Gemini') throw Error('HTTP 429');
      return 'bijdrage van ' + m;
    }
    assert.ok(p.includes('bijdrage van GitHub Copilot'));
    assert.ok(p.includes('bijdrage van Qwen 3 4B'));
    return 'De mascotte is paars.';
  });
  await c.run(j);
  assert.equal(j.state, 'Klaar');
  assert.equal(seen.length, models.length);
  assert.equal(new Set(seen).size, models.length);
  assert.ok(peak >= 4);
  assert.equal(j.team.at(-1).sources.length, 5);
  assert.equal(j.team.filter((a) => a.state === 'Overgeslagen').length, 1);
  assert.equal(j.team.at(-1).result, 'De mascotte is paars.');
});
test('Eén schrijver ontvangt de projectmap, adviseurs uitsluitend tekst', async (t) => {
  let count = 0;
  const { j, c, project } = make(
    t,
    async (m, p, s, dir, ro, plan, a) => {
      if (dir) {
        count++;
        assert.equal(dir, project);
        assert.equal(ro, false);
        assert.equal(a.stage, 2);
        fs.writeFileSync(path.join(dir, 'resultaat.txt'), 'nieuwe versie');
      } else assert.ok(ro);
      return 'Klaar';
    },
    { edit: true },
  );
  await c.run(j);
  assert.equal(count, 1);
  assert.equal(j.state, 'Klaar');
});
test('Codex-reserve laat de overige modellen en samenvatting doorwerken', async (t) => {
  const { j, c } = make(t, async (m, p, s) => {
    if (m.startsWith('gpt-')) throw Error('Codex-reserve');
    return 'Het is groen.';
  });
  await c.run(j);
  assert.equal(j.state, 'Klaar');
  assert.equal(j.team.at(-1).model, 'Gemini');
  assert.equal(j.team.at(-1).result, 'Het is groen.');
});
test('Bij een lege Codex-limiet kan de lokale schrijver echt een programma aanmaken', async (t) => {
  const { j, c, project } = make(
    t,
    async (m, p, s, dir, ro, plan, a) => {
      if (a.stage === 1) return 'bouw een somfunctie';
      if (m.startsWith('gpt-')) throw Error('quota exceeded');
      assert.equal(plan, 'write');
      return JSON.stringify({
        files: [{ path: 'src/som.py', find: '', replace: 'def som(a,b):\n return a + b\n' }],
      });
    },
    { edit: true },
  );
  await c.run(j);
  assert.equal(j.state, 'Klaar');
  assert.equal(
    fs.readFileSync(path.join(project, 'src/som.py'), 'utf8'),
    'def som(a,b):\n return a + b\n',
  );
});
test('Keuze werkt per project, offline sluit ook visuele cloudmodellen uit', (t) => {
  const { j, prefs, dir } = make(t, () => {});
  assert.equal(prefs.read(j.rootId).mode, 'all');
  prefs.set(j.rootId, { mode: 'offline', access: 'read', excluded: ['Gemma 3 4B'] });
  const value = fleet.createPreferences(dir).read(j.rootId);
  assert.equal(value.access, 'read');
  assert.equal(fleet.createPreferences(dir).read().mode, 'all');
  assert.deepEqual(
    council.organize(j, { models }, value).team.map((a) => a.model),
    ['Qwen 3 4B'],
  );
  assert.throws(() => council.organize(j, { models }, value, true));
  assert.throws(() => prefs.set(j.rootId, { mode: 'test' }));
});
test('Leeg Copilot-quotum en Codex in reserve worden niet ingezet', () => {
  const r = fleet.describe({
    available: models,
    catalog: models,
    quota: { hold: true, windows: [{}], remaining: 5, reserve: 5 },
    copilot: { chat: { hasQuota: false, remainingPercentage: 0 } },
    gemini: { models: ['Gemini'] },
    offline: [],
    extras: [],
  });
  assert.deepEqual(r.models, ['Gemini']);
});
test('Een expliciet gekozen model blijft gekozen na herstart en deelt niets bij uitval', (t) => {
  const { dir, j, prefs } = make(t, () => {});
  prefs.set('default', { mode: 'all', access: 'always', interview: 'auto' });
  prefs.set(j.rootId, { mode: 'one', model: 'Qwen 3 4B', interview: 'always' });
  const after = fleet.createPreferences(dir);
  const p = after.read(j.rootId);
  assert.equal(p.model, 'Qwen 3 4B');
  assert.equal(p.interview, 'always');
  assert.equal(p.access, 'always');
  const job = { ...j, preferred: p.model };
  const plan = council.organize(job, { models }, p);
  assert.deepEqual(plan.leaders, ['Qwen 3 4B']);
  assert.deepEqual(
    plan.team.map((a) => a.model),
    ['Qwen 3 4B'],
  );
  assert.throws(() => council.organize(job, { models: ['Gemini'] }, p));
  assert.throws(() => council.organize(job, { models }, { ...p, excluded: ['Qwen 3 4B'] }));
  after.set(j.rootId, { inherit: true });
  assert.deepEqual(after.read(j.rootId), after.read('default'));
  assert.equal(after.read(j.rootId).model, undefined);
});
test('Een keuze voor één Codex-model zet alle overige modellen buiten de opdracht', () => {
  const chosen = { preferred: 'gpt-6.2-sol', task: 'Waar staat de score?' };
  const result = council.organize(chosen, { models }, { mode: 'one' });
  assert.deepEqual(result.leaders, [chosen.preferred]);
  assert.equal(result.team.length, 1);
  assert.equal(council.organize(chosen, { models }, { mode: 'all' }).team.length, models.length);
});
test('Wachtrij houdt GPU en CPU uit elkaar en slaat geannuleerd werk over', async () => {
  const pool = require('../src/ai/worker-pool.cjs').create(() => 2),
    ctrl = new AbortController(),
    taken = new Set();
  const run = (lane) =>
    new Promise((resolve) => {
      assert.ok(!taken.has(lane));
      taken.add(lane);
      setTimeout(() => {
        taken.delete(lane);
        resolve(lane);
      }, 25);
    });
  const a = pool.submit(run, new AbortController().signal),
    b = pool.submit(run, new AbortController().signal),
    c = pool.submit(run, ctrl.signal);
  ctrl.abort();
  await assert.rejects(c);
  assert.deepEqual(await Promise.all([a, b]), [0, 1]);
  assert.equal(pool.stats().waiting, 0);
});
test('Ieder beschikbaar model krijgt een eigen taak, één uitvoerder, inclusief aanvullende diensten', () => {
  const cloud = require('../src/ai/google-models.cjs').names;
  const models = [
    ...Array.from({ length: 9 }, (_, i) => 'gpt-example-' + i),
    ...cloud,
    'GitHub Copilot',
    ...Object.keys(require('../src/ai/local-ai.cjs').files),
    ...Array.from({ length: 9 }, (_, i) => 'OpenRouter · lab/text-' + i + ':free'),
  ];
  for (const j of [
    { edit: false, task: 'Geef een voorbeeld.' },
    { edit: true, task: 'Maak een website.' },
    { edit: true, task: 'Bouw een game.' },
  ]) {
    const { team } = council.organize(j, { models }, { mode: 'all' });
    assert.equal(team.length, models.length);
    assert.equal(new Set(team.map((x) => x.name)).size, team.length);
    assert.equal(team.filter((x) => !x.readOnly).length, j.edit ? 1 : 0);
    assert.ok(team.every((a) => !a.name.startsWith('Specialist ')));
  }
});
test('Eén lokale geheugenopvraging voedt alle adviseurs én de lokale schrijver', async (t) => {
  let reads = 0,
    delivered = 0;
  const fact = 'De afgesproken kleur is meloengeel.';
  const { j, c, prefs } = make(
    t,
    async (m, prompt, s, d, r, plan) => {
      assert.ok(prompt.includes(fact));
      delivered++;
      if (plan === 'patch')
        return JSON.stringify({ find: '', replace: 'const color = "meloengeel"' });
      return 'De afgesproken kleur is geschikt.';
    },
    { edit: true, task: 'Maak kleur.js met de afgesproken kleur.' },
    () => {
      reads++;
      return fact;
    },
  );
  prefs.set(j.rootId, { mode: 'offline' });
  j.council.mode = 'offline';
  await c.run(j);
  assert.equal(j.state, 'Klaar');
  assert.equal(reads, 1);
  assert.equal(delivered, 2);
  assert.equal(j.team.at(-1).name, 'Developer');
});

test('Slim vraagt twee snelle adviezen voor Bahrein en behoudt het hele team voor grote opdrachten', () => {
  const j = { task: 'Wat is de ideale strategie in F1 26 voor Bahrein?' };
  council.configure(j, { mode: 'auto' });
  const inventory = { models: [...models, 'Gemini 3.5 Flash-Lite'] };
  const team = council.organize(j, inventory, j.council).team;
  assert.deepEqual(
    team.map((a) => a.model),
    ['Gemini', 'GitHub Copilot', 'Gemini 3.5 Flash-Lite'],
  );
  council.configure(j, { mode: 'all' });
  assert.equal(j.council.mode, 'all');
  for (const more of [
    { edit: true },
    { teamRequested: true },
    { task: 'Vergelijk uitgebreid de verschillende strategieën.' },
    { media: ['clip'] },
  ]) {
    const job = { ...j, ...more };
    council.configure(job, { mode: 'auto' });
    assert.equal(job.council.mode, 'all');
  }
});

test('Een schrijver die alleen zegt dat hij het heeft gedaan levert geen afgeronde opdracht op', async (t) => {
  const { j, c } = make(t, async () => 'Alle bestanden zijn veranderd. Wil je dat ik begin?', {
    edit: true,
    task: 'Maak de startpagina blauw.',
  });
  await c.run(j);
  assert.equal(j.state, 'Fout');
  assert.match(j.team.at(-1).error, /Geen wijziging/);
  assert.equal(j.council.changed, undefined);
});
test('Een project met alleen lezen blokkeert ook een expliciete schrijfopdracht', async (t) => {
  let writes = 0;
  const { j, c, prefs } = make(
    t,
    async () => {
      writes++;
      return 'antwoord';
    },
    { edit: true, task: 'Maak een startpagina.' },
  );
  prefs.set(j.rootId, { access: 'read' });
  await c.run(j);
  assert.equal(j.state, 'Fout');
  assert.equal(writes, 0);
});
test('Spreektaal en randvoorwaarden houden de bewerkopdracht intact', () => {
  const edit = require('../src/chat/project-edit.cjs');
  for (const s of [
    'Kan je de bug in menu.js aanpassen zodat hij niet meer hapert?',
    'Maak een game die niet vastloopt',
    'Ik wil dat je de knop iets groter maakt',
    'Bouw een nieuwe layout en raak de kop niet aan.',
    'Zorg ervoor dat de kleuren kloppen.',
    'Zou je de navigatie meteen willen verbeteren?',
    'Fix de fout in app.js',
    'Pas mijn script aan.',
  ])
    assert.equal(edit(s), true, s);
  for (const s of [
    'Waarom moet ik dit aanpassen?',
    'Ik wil dat je me vertelt hoe dit werkt.',
    'Leg uit hoe ik dat kan maken.',
    'Maak alleen een plan',
    'Verander niets, alleen advies.',
    'Kan je mij uitleggen hoe ik dat moet aanpassen?',
    'Schrijf een prompt voor de ontwerper.',
    'Maak geen wijzigingen in de code.',
    'Geef de code in deze chat.',
  ])
    assert.equal(edit(s), false, s);
});

test('Eco bewaart de voorkeur, spaart adviezen en telt de werkelijke promptlengte', async (t) => {
  const prompts = [];
  const { j, c, prefs, dir } = make(
    t,
    async (model, input) => {
      prompts.push(input);
      return 'De mascotte is oranje met witte stippen.';
    },
    {},
    () => 'herinnering '.repeat(700),
  );
  prefs.set('default', { mode: 'auto', eco: 'auto' });
  assert.equal(fleet.createPreferences(dir).read(j.rootId).eco, 'auto');
  assert.throws(() => prefs.set('default', { eco: 'invalid' }));
  council.configure(j, prefs.read(j.rootId));
  await c.run(j);
  assert.equal(j.state, 'Klaar');
  assert.equal(prompts.length, 2);
  assert.equal(j.council.eco.calls, prompts.length);
  assert.equal(
    j.council.eco.characters,
    prompts.reduce((a, b) => a + b.length, 0),
  );
  assert.ok(prompts.every((p) => p.length < 5500 && p.includes(j.task)));
});
test('Eco kiest één antwoord voor een begroeting, respecteert expliciete teams en houdt zware taken intact', () => {
  const setup = (task, mode, eco, extra = {}) => {
    const j = { task, ...extra };
    council.configure(j, { mode, eco });
    const inventory = { models: [...models, 'Gemini 3.5 Flash-Lite'] };
    return { policy: j.council.eco, team: council.organize(j, inventory, j.council).team };
  };
  assert.equal(setup('Hoi', 'auto', 'auto').team.length, 1);
  assert.equal(setup('Wat is CSS?', 'auto', 'auto').policy.omitted, 1);
  assert.equal(setup('Wat is CSS?', 'auto', 'off').team.length, 3);
  assert.equal(setup('Wat is CSS?', 'all', 'auto').policy, null);
  assert.equal(setup('Analyseer de API', 'auto', 'auto', { edit: true }).policy, null);
  assert.equal(setup('test', 'auto', 'on', { teamRequested: true }).policy, null);
  const on = setup('Wijzig code', 'all', 'on', { edit: true, withoutCodex: true });
  assert.equal(on.policy.compact, false);
  assert.equal(on.team.at(-1).name, 'Developer');
  assert.ok(on.team.every((a) => !a.model.startsWith('gpt-')));
  assert.equal(
    setup('Hallo', 'offline', 'on').team.some((a) => a.model === 'Gemini'),
    false,
  );
});

test('Zonder Codex herstelt de schrijver JSON en een mislukte echte projecttest vóór opslag', async (t) => {
  const prompts = [],
    modelsUsed = [];
  const original = 'module.exports = x => x;';
  const { j, c, project } = make(
    t,
    async (m, p, s, d, ro, plan, a) => {
      modelsUsed.push(m);
      if (a.stage === 1) return 'Controleer de berekening.';
      prompts.push(p);
      if (prompts.length === 1) return 'geen JSON';
      assert.equal(fs.readFileSync(path.join(project, 'som.cjs'), 'utf8'), original);
      const patch = { find: '=> x;', replace: prompts.length === 2 ? '=> x + 1;' : '=> x + 2;' };
      return 'Hier is de wijziging:\n' + JSON.stringify({ files: [{ path: 'som.cjs', ...patch }] });
    },
    { edit: true, withoutCodex: true, task: 'Wijzig som.cjs zodat er twee bij komen.' },
  );
  fs.writeFileSync(path.join(project, 'som.cjs'), original);
  fs.writeFileSync(
    path.join(project, 'som.test.cjs'),
    "require('node:test')('som',()=>require('node:assert').equal(require('./som.cjs')(1),3))",
  );
  await c.run(j);
  assert.equal(j.state, 'Klaar', j.team.at(-1).error);
  assert.equal(prompts.length, 3);
  assert.match(prompts[1], /Ongeldig JSON/);
  assert.match(prompts[2], /Projecttest mislukt/);
  assert.ok(!modelsUsed.some((m) => m.startsWith('gpt-')));
  assert.match(j.council.verification, /1 Node-tests geslaagd/);
  assert.equal(
    fs.readFileSync(path.join(project, 'som.cjs'), 'utf8'),
    'module.exports = x => x + 2;',
  );
});
test('Herhaalde foute voorstellen stoppen zonder de bron te overschrijven', async (t) => {
  let n = 0;
  const { j, c, project } = make(
    t,
    async (m, p, s, d, ro, plan, a) => {
      if (a.stage === 1) return 'advies';
      n++;
      return JSON.stringify({ files: [{ path: 'app.js', find: '1', replace: '(;;' }] });
    },
    { edit: true, withoutCodex: true, task: 'Wijzig app.js' },
  );
  fs.writeFileSync(path.join(project, 'app.js'), 'const x=1;');
  await c.run(j);
  assert.equal(j.state, 'Fout');
  assert.equal(n, 3);
  assert.match(j.team.at(-1).error, /syntaxis/);
  assert.equal(fs.readFileSync(path.join(project, 'app.js'), 'utf8'), 'const x=1;');
});
test('Losse chat kan in eigen werkmap met één model herstellen en bewaart de scope', async (t) => {
  const chat = require('../src/chat/chat.cjs');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'los-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = {
    id: require('node:crypto').randomUUID(),
    standalone: true,
    task: '',
    state: 'Klaar',
  };
  const task = 'Maak kleur.js';
  assert.throws(() => chat.follow([root], root.id, task, true, base));
  assert.equal(chat.follow([root], root.id, 'Vraag', false, base).project, undefined);
  const next = chat.follow([root], root.id, task, true, base, true);
  assert.equal(next.project, path.join(base, 'Projecten', root.id));
  let count = 0;
  const { j, c } = make(
    t,
    async (m, p, s, d, ro, plan, a) => {
      if (a.stage === 1) return 'advies';
      return ++count === 1 ? 'ongeldig' : JSON.stringify({ find: '', replace: 'const x=2;' });
    },
    { standalone: true, task, edit: true, withoutCodex: true, preferred: 'Qwen 3 4B' },
  );
  j.council.mode = 'one';
  await c.run(j);
  assert.equal(j.state, 'Klaar', j.team.at(-1).error);
  assert.equal(count, 2);
});

test('Ingetrokken toegang tijdens schrijven voorkomt opslag', async (t) => {
  const { j, c, prefs, project } = make(
    t,
    async (m, p, s, d, ro, plan, a) => {
      if (a.stage === 1) return 'advies';
      prefs.set(j.rootId, { access: 'read' });
      return JSON.stringify({ files: [{ path: 'app.js', find: '', replace: 'const a=1;' }] });
    },
    { edit: true, withoutCodex: true, task: 'Maak app.js' },
  );
  await c.run(j);
  assert.equal(j.state, 'Fout');
  assert.match(j.team.at(-1).error, /toegang veranderd/);
  assert.equal(fs.existsSync(path.join(project, 'app.js')), false);
});
test('Geen tests, annulering en verwijderde testdekking worden niet als geslaagde tests gemeld', async (t) => {
  const { verify } = require('../src/projects/project-recovery.cjs');
  const { project } = make(t, async () => {});
  const ctrl = new AbortController();
  const patch = [{ name: 'a.txt', text: 'Hallo', hash: null }];
  assert.match(await verify(project, patch, ctrl.signal), /niet automatisch bevestigd/);
  const file = 'a.test.js';
  fs.writeFileSync(path.join(project, file), "require('node:test')('test',()=>{})");
  const current = require('../src/projects/project-files.cjs').read(project, file);
  await assert.rejects(
    verify(project, [{ ...current, text: '// uitgeschakeld' }], ctrl.signal),
    /intact/,
  );
  ctrl.abort();
  await assert.rejects(verify(project, patch, ctrl.signal), /abort/i);
});

test('Mapbevestiging hergebruikt alleen de mislukte opdracht voor exact dezelfde map', () => {
  const edit = require('../src/chat/project-edit.cjs');
  const message = 'ik heb de projectmap geselecteerd';
  const prev = { edit: true, state: 'Fout', folder: 'jarvis', task: 'Maak de kalender in app.js' };
  assert.equal(edit.retry(message, prev, 'jarvis'), prev.task);
  for (const changed of [
    { state: 'Klaar' },
    { folder: 'anders' },
    { selfEdit: true },
    { files: ['app.js'] },
    { council: { changed: ['app.js'] } },
  ])
    assert.equal(edit.retry(message, { ...prev, ...changed }, 'jarvis'), '');
  assert.equal(edit.retry(message + ' maar wacht', prev, 'jarvis'), '');
});
test('Een leeg antwoord blijft modelinstructie, nieuwe inhoud wordt alleen voor een nieuw pad geaccepteerd', () => {
  const { parse, session } = require('../src/projects/project-recovery.cjs');
  const empty = '{"files":[]}';
  const repair = session();
  assert.throws(
    () => parse(empty, null, { files: [] }),
    (e) => {
      repair.reject(e, empty);
      assert.doesNotMatch(repair.reason, /find|replace|path/);
      assert.match(repair.feedback(null), /replace/);
      return true;
    },
  );
  const text = '{"files":[{"path":"kleur.js","content":"const x=1;"}]}';
  assert.equal(parse(text, null, { files: [] })[0].text, 'const x=1;');
  assert.throws(() => parse(text, null, { files: [{ name: 'kleur.js', text: 'gebruikerscode' }] }));
});

test('Jarvis gebruikt de gekoppelde map en bewerkt de Windows-starter zonder Codex', async t=>{
  const prompts=[];
  const {j,c,project}=make(t,async(m,p,s,d,ro,plan,a)=>{
    if(a.stage===1)return 'advies';
    prompts.push(p);
    if(prompts.length===1)return JSON.stringify({files:[],summary:'Wat is het exacte Windows-pad van de JARVIS-map waarin Start-JARVIS.cmd moet staan?'});
    return JSON.stringify({files:[{path:'Start-JARVIS.cmd',find:'python jarvis.py',replace:'cd /d "%~dp0"\r\npython jarvis.py'}]});
  },{folder:'jarvis',edit:true,withoutCodex:true,task:'Herstel Start-JARVIS.cmd. Ontbrekende bestanden: jarvis.py requirements.txt'});
  for(const [name,text] of Object.entries({'Start-JARVIS.cmd':'@echo off\r\npython jarvis.py','jarvis.py':'print("ok")','requirements.txt':'requests'}))
    fs.writeFileSync(path.join(project,name),text);
  await c.run(j);
  assert.equal(j.state,'Klaar',j.team.at(-1).error);
  assert.equal(prompts.length,2);
  assert.match(prompts[0],/python jarvis.py/);
  assert.match(prompts[1],/al gekoppeld/);
  assert.ok(!prompts[1].includes(project));
  assert.match(fs.readFileSync(path.join(project,'Start-JARVIS.cmd'),'utf8'),/%~dp0/);
});
test('Een model kan ontbrekende code in dezelfde werkmap bijlezen, ook na de eerste selectie', async t=>{
  const prompts=[];
  const {j,c,project}=make(t,async(m,p,s,d,ro,plan,a)=>{
    if(a.stage===1)return 'advies';
    prompts.push(p);
    if(prompts.length===1)return JSON.stringify({files:[],summary:'De code is afgekapt. Kun je de volledige bestanden web/app.js en ai_network.py aanleveren?'});
    return JSON.stringify({files:[{path:'web/app.js',find:'const eind = 0;',replace:'const eind = 1;'}]});
  },{edit:true,withoutCodex:true,task:'Herstel web/app.js en web/index.html'});
  fs.mkdirSync(path.join(project,'web'));
  fs.writeFileSync(path.join(project,'web/app.js'),'//'+ 'x'.repeat(12000)+'\nconst eind = 0;');
  fs.writeFileSync(path.join(project,'web/index.html'),'<html></html>');
  fs.writeFileSync(path.join(project,'ai_network.py'),'print("netwerk")');
  await c.run(j);
  assert.equal(j.state,'Klaar',j.team.at(-1).error);
  assert.doesNotMatch(prompts[0],/const eind/);
  assert.match(prompts[1],/const eind/);
  assert.match(prompts[1],/netwerk/);
  assert.ok(fs.readFileSync(path.join(project,'web/app.js'),'utf8').endsWith('const eind = 1;'));
});
