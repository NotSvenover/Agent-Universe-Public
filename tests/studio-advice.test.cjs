const assert = require('node:assert/strict');
const test = require('node:test');
const council = require('../src/ai/council.cjs');

const models = ['Gemini', 'GitHub Copilot', 'Qwen Coder 7B', 'Qwen Coder 3B', 'Gemma 3 4B'];

function simulate(ask, available = models) {
  const running = new Map();
  const j = { id: 'm', rootId: 'c', task: 'Welke blokken zijn er?', studio: { label: 'Test' } };
  const prefs = { mode: 'all', excluded: [] };
  const session = { tools: [], context: async () => 'Workspace.Red', close() {} };
  const app = council.create({
    running,
    studioAdviceMs: 35,
    studioChat: { begin: () => session },
    allJobs: () => [j],
    chat: { rootId: () => 'c', recent: () => ({}) },
    fleet: {
      prefs: { read: () => prefs },
      status: async () => ({ models: available, lanes: { capacity: 1 } }),
    },
    save() {},
    checked: () => ask,
    images: () => [],
    remember: () => '',
  });
  council.configure(j, prefs);
  return { j, app, running };
}

test(
  'Studio uses prompt advice once, drops queued readers and ignores late replies',
  { timeout: 3000 },
  async () => {
    const started = [];
    let release, cutoff;
    const { j, app } = simulate(async (model, input, signal, dir, read, plan, actor) => {
      if (actor.stage === 2) {
        assert.match(input, /controleer de kleur/);
        assert.equal(signal.aborted, false);
        return '{"answer":"Rood."}';
      }
      started.push(model);
      if (model === 'GitHub Copilot') return 'controleer de kleur';
      cutoff = signal;
      return new Promise((resolve) => {
        release = resolve;
      });
    });
    await app.run(j);
    assert.equal(j.state, 'Klaar');
    assert.equal(cutoff.aborted, true);
    assert.equal(started.length, 2);
    assert.equal(j.team.filter((a) => a.reason === 'Adviesronde gesloten').length, 3);
    assert.deepEqual(j.team.at(-1).sources, ['GitHub Copilot']);
    const before = JSON.stringify(j);
    release('te laat');
    await new Promise(setImmediate);
    assert.equal(JSON.stringify(j), before);
  },
);

test(
  'Studio can still choose a local writer when slow advice expired',
  { timeout: 3000 },
  async () => {
    const { j, app } = simulate(
      async (model, input, signal, dir, read, plan, actor) => {
        if (actor.stage === 1)
          return new Promise((ok, fail) => {
            signal.addEventListener('abort', () => fail(signal.reason), { once: true });
          });
        if (model === 'Gemini') throw Error('HTTP 429');
        assert.equal(signal.aborted, false);
        return '{"answer":"Rood."}';
      },
      ['Gemini', 'Qwen Coder 7B'],
    );
    await app.run(j);
    assert.equal(j.state, 'Klaar');
    assert.equal(j.team.at(-1).model, 'Qwen Coder 7B');
  },
);

test(
  'Stopping during a Studio advice window does not schedule an executor',
  { timeout: 3000 },
  async () => {
    let leaders = 0;
    const { j, app, running } = simulate(async (model, input, signal, dir, read, plan, actor) => {
      if (actor.stage === 2) leaders++;
      j.state = 'Gestopt';
      running.get(j.id).abort();
      return new Promise(() => {});
    });
    await app.run(j);
    assert.equal(leaders, 0);
    assert.equal(j.state, 'Gestopt');
    assert.equal(running.size, 0);
  },
);
