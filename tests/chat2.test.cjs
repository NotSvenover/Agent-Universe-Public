const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const chat = require('../src/chat/chat.cjs');
test('Een vertakking bewaart alleen de eerdere gespreksinhoud en geen toegang of latere tekst', (t) => {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'chat2-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const jobs = [],
    start = () =>
      require('../src/projects/projects.cjs')({
        dir,
        base: dir,
        jobs,
        history: () => [],
        running: new Map(),
        chat,
        save: () => {},
      });
  const api = start(),
    id = api.action({ op: 'newChat' });
  for (const q of ['eerste vraag', 'later bericht']) {
    const msg = chat.follow(jobs, jobs[0].id, q, false, dir);
    msg.state = 'Klaar';
    Object.assign(msg.team[0], { state: 'Klaar', result: 'antwoord ' + q });
    jobs.unshift(msg);
  }
  const cut = jobs[1].id;
  const next = api.action({ op: 'branchChat', id, key: cut });
  const copy = jobs[0];
  assert.equal(copy.project, undefined);
  assert.equal(copy.branchHistory.length, 1);
  const context = chat.recent(jobs, chat.follow(jobs, next, 'vervolg', false, dir)).history;
  assert.match(context, /eerste vraag/);
  assert.doesNotMatch(context, /later bericht/);
  assert.throws(() => api.action({ op: 'branchChat', id, key: next }));
  api.action({ op: 'chatOption', key: 'pin', id, items: true });
  api.action({ op: 'chatOption', key: 'archive', id, items: true });
  assert.equal(start().state().chatOptions[id].pin, true);
  assert.equal(start().state().chatOptions[id].archive, true);
  assert.throws(() => api.action({ op: 'enqueue', id, items: ['wijzig'], build: true }));
  api.action({ op: 'enqueue', id, items: ['vertel meer'], build: false });
  assert.equal(api.state().waiting.length, 1);
});
const markup = require('../ui/app/answer.js');
test('Chat formatting escapes model HTML and links and supports tables, lists and code', () => {
  const html = markup(
    '# Titel\n- Een\n- Twee\n|A|B|\n|---|---|\n|1|2|\n[bron](https://example.org)\n<img onerror="x">\n[klik](javascript:alert())\n```js\nconst n=1;\n```',
  );
  for (const part of ['<table>', '<li>', '<h2>', 'href="https://example.org/"', '<b>const</b>'])
    assert.ok(html.includes(part));
  assert.doesNotMatch(html, /<img|href="javascript/);
});
test('Stream publishes only public response, handles split UTF8 and rejects interrupted output', async () => {
  const read = require('../src/chat/stream.cjs'),
    seen = [];
  const packet = Buffer.from(
    '{"thinking":"hidden","response":"é"}\n{"done":true,"response":"!","eval_count":2}',
  );
  const reply = await read({ ok: true, body: [...packet].map((b) => Buffer.from([b])) }, (s) =>
    seen.push(s),
  );
  assert.deepEqual(seen, ['é', 'é!']);
  assert.equal(reply.eval_count, 2);
  assert.equal(reply.response, 'é!');
  await assert.rejects(
    read(new Response('{"response":"stuk"}'), () => {}),
    /verbinding/,
  );
});
test('Vergelijken en herstellen respecteert de map, de hash en de toegang', (t) => {
  const src = require('../src/projects/project-files.cjs'),
    dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'chat2-files-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const id = require('crypto').randomUUID(),
    root = path.join(dir, 'Projecten', id),
    name = 'main.js';
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, name), 'let x=1;');
  const { revisions } = src.apply({
    dir,
    id,
    root,
    files: [{ name, text: 'let x=2;', hash: src.read(root, name).hash }],
  });
  const jobs = [
    { id: 'turn', rootId: id, council: { revisions } },
    { id, project: root },
  ];
  let access = 'read';
  const api = src.create({
    dir,
    base: dir,
    allJobs: () => jobs,
    chat,
    running: new Map(),
    prefs: { read: () => ({ access }) },
  });
  const compare = () => api.action({ id, key: 'compare', items: { turn: 'turn', name } });
  const { current, previous } = compare();
  assert.equal(previous, 'let x=1;');
  const restore = () =>
    api.action({ id, key: 'save', items: { name, hash: current.hash, text: previous } });
  assert.throws(restore, /toegang/);
  access = 'write';
  restore();
  assert.equal(src.read(root, name).text, previous);
  assert.throws(compare, /gewijzigd/);
});
