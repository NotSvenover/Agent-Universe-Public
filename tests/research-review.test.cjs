const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { create } = require('../src/learning/research-review.cjs'),
  usage = require('../src/usage/usage.cjs');
const batch = [
  { summary: 'Render only the visible elements in a very long list.', src: { key: 'virtual' } },
];
const stats = (id) => ({ id, active: [] });
const codexModel = (m) => m.startsWith('gpt-');
async function fixture(t, initial) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-research-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const end = Math.floor(Date.now() / 1000) + 604800;
  const p = { usage: initial, pref: { mode: 'all', excluded: [] }, calls: [] };
  let research;
  const meter = usage.create(
    dir,
    (q) => research?.protect(q),
    async () =>
      p.usage === null
        ? {}
        : {
            rateLimits: {
              primary: { usedPercent: p.usage, windowDurationMins: 10080, resetsAt: end },
            },
          },
  );
  const models = [
    'gpt-test',
    'gpt-test-2',
    'GitHub Copilot',
    'GitHub Copilot · included',
    'Gemini',
    'Gemini 3.5 Flash-Lite',
    'OpenRouter · test:free',
    'Ollama · example',
    'Qwen 3 4B',
    'Gemma 3 4B',
    'Claude',
  ];
  const fleet = {
    prefs: { read: () => p.pref },
    status: async () => ({ models: p.models || models }),
  };
  const checked = (job) => async (model, input, signal, project, review) => {
    assert.equal(project, undefined);
    assert.equal(review, true);
    const call = async () => {
      p.calls.push(model);
      p.lastInput = input;
      if (codexModel(model) && p.pause)
        await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }));
      signal.throwIfAborted();
      return '[0]';
    };
    return codexModel(model) ? meter.run(job, call) : call();
  };
  research = create({ fleet, meter, codexModel, checked, routing: { mode: 'auto' } });
  await meter.check();
  return Object.assign(p, {
    research,
    meter,
    review: (id = 'r1') => research.review(batch, new AbortController().signal, stats(id)),
  });
}
test('Focus permits general knowledge and sends reviewers only public excerpts', async (t) => {
  const s = await fixture(t, 0);
  const status = { ...stats('focused'), topics: ['persoonlijk leerdoel'] };
  const excerpt = {
    summary: 'Aperture determines how much light reaches the camera.',
    src: { key: 'photo', title: 'Photography' },
  };
  const votes = await s.research.review([excerpt], new AbortController().signal, status);
  assert.ok(votes.length);
  assert.match(s.lastInput, /non-technical subjects/);
  assert.match(s.lastInput, /Photography/);
  assert.doesNotMatch(s.lastInput, /persoonlijk leerdoel/);
});
test('Explicit no-Codex excludes every Codex model even with capacity, in a later batch and after a preference change', async (t) => {
  const s = await fixture(t, 0);
  const r = stats('skip');
  r.withoutCodex = true;
  for (const n of [1, 2]) await s.research.review(batch, new AbortController().signal, r);
  assert.equal(s.calls.filter(codexModel).length, 0);
  assert.ok(s.calls.length >= 4);
  assert.equal(r.attempts.codex, undefined);
  assert.equal(r.attempts.google, 2);
  s.pref = { mode: 'one', model: 'gpt-test', excluded: [] };
  assert.deepEqual(await s.research.review(batch, new AbortController().signal, r), []);
  s.research.finish(r.id);
  await s.review('next');
  assert.equal(s.calls.filter(codexModel).length, 1);
});
test('Reviewers rotate across available families. Offline settings, exclusions and hard stops stay in force', async (t) => {
  const s = await fixture(t, 4);
  const votes = await s.review();
  assert.equal(votes.length, 6);
  assert.equal(s.calls.filter(codexModel).length, 1);
  assert.equal(s.calls.includes('Claude'), false);
  s.calls.length = 0;
  await s.review();
  assert.ok(
    s.calls.includes('Gemini 3.5 Flash-Lite') && s.calls.includes('GitHub Copilot · included'),
  );
  s.calls.length = 0;
  s.pref.mode = 'offline';
  s.pref.excluded = ['Ollama · example'];
  await s.review();
  assert.equal(s.calls.length, 1);
  assert.match(s.calls[0], /4B/);
});
test('The daily exception is valid for one live round and cannot override a real block or a missing measurement', async (t) => {
  const s = await fixture(t, 14);
  const { day } = s.research.status();
  assert.ok(day);
  await s.review();
  assert.ok(s.calls.length && !s.calls.some(codexModel));
  assert.throws(() => s.research.allow('r1', '2020-01-01'));
  s.research.allow('r1', day);
  await s.review();
  await s.review();
  assert.equal(s.calls.filter(codexModel).length, 2);
  assert.equal(s.meter.get().hold, true);
  assert.equal(s.research.status().once, true);
  s.research.finish('r1');
  s.calls.length = 0;
  await s.review('r2');
  assert.ok(!s.calls.some(codexModel));
  s.research.allow('r2', day);
  for (const x of [98, null]) {
    s.usage = x;
    await s.meter.check();
    assert.equal(s.research.status().hold, true);
    assert.throws(() => s.research.allow('r2', day));
    await s.review('r2');
    assert.ok(!s.calls.some(codexModel));
  }
});
test('A hard block mid-batch interrupts just the Codex review', async (t) => {
  const s = await fixture(t, 11);
  s.pause = true;
  const reviewing = s.review();
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(s.calls.some(codexModel));
  s.usage = 14;
  await s.meter.check();
  const votes = await reviewing;
  assert.equal(votes.length, s.calls.length - 1);
  assert.ok(votes.every((v) => v.keep));
  assert.equal(s.research.status().hold, true);
});

test('Learning may use enabled Claude reviewers but never a Fable ticket, including after restart', async (t) => {
  const s = await fixture(t, 0);
  s.models = ['Claude · Opus 5.5', 'Claude · Fable 5.2', 'gpt-test'];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-review-'));
  const session = require('../src/learning/learning-session.cjs').create(dir, Date.now);
  const round = session.make(5, true, false, true);
  const status = { ...stats(round.id), withoutCodex: true, checked: 1, added: 0, failed: 0 };
  await s.research.review(batch, new AbortController().signal, status);
  assert.deepEqual(s.calls, ['Claude · Opus 5.5']);
  session.persist(round, status);
  try {
    assert.deepEqual(session.read().attempts, { claude: 1 });
  } finally {
    fs.unlinkSync(path.join(dir, 'learning-session.json'));
    fs.rmdirSync(dir);
  }
});

test('Extra dagruimte is geïsoleerd per actieve ronde', async (t) => {
  const { research: r } = await fixture(t, 14);
  r.allow('a', r.status().day);
  assert.equal(r.status('a').once, true);
  assert.equal(r.status('b').once, false);
  await r.review(batch, new AbortController().signal, stats('b'));
  r.finish('b');
  assert.equal(r.status('a').once, true);
  r.finish('a');
  assert.equal(r.status('a').once, false);
});
test('Slim verdeelt broncontrole over beide Gemmas zonder standaard Codex te belasten', async (t) => {
  const s = await fixture(t, 0);
  s.pref.mode = 'auto';
  s.models = ['Gemini', 'Gemma 4 26B · Google', 'Gemma 4 31B · Google', 'gpt-test'];
  await s.review();
  await s.review();
  assert.deepEqual(s.calls, s.models.slice(1, 3));
});
