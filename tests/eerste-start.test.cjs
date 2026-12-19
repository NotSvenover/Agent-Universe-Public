const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { create, clean } = require('../src/ai/eerste-start.cjs');
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'universe-eerste-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const log = [];
  const input = {
    dir,
    refresh() {},
    setup: { status: () => ({ extras: false }), start: (k) => log.push(k) },
    client: {
      installed: () => false,
      invalidate() {},
      family: async () => null,
      busy: () => false,
    },
    downloads: {
      status: () => ({ busy: false }),
      start: () => log.push('download'),
      cancel: () => log.push('stop'),
    },
  };
  return { dir, open: (overrides = {}) => create({ ...input, ...overrides }), log, input };
}
test('Bestaande installaties tonen een voorstel zonder ongevraagd instellingen te bewaren', async (t) => {
  const { open, dir, log } = fixture(t);
  const service = open({ existing: () => true });
  const initial = await service.action({ key: 'status' });
  assert.equal(initial.existing, true);
  assert.equal(initial.first, true);
  assert.ok(initial.settings.providers.includes('codex'));
  await assert.rejects(
    service.action({ key: 'save', items: { local: 'later', providers: ['claude'], allowed: [] } }),
  );
  assert.equal(fs.existsSync(path.join(dir, 'eerste-start.json')), false);
  assert.deepEqual(log, []);
});
test('Een eenmalige opdracht blokkeert een serverwissel tot de definitieve reactie', async (t) => {
  const { open, input } = fixture(t);
  let done;
  const service = open({
    client: {
      ...input.client,
      decide: () =>
        new Promise((resolve) => {
          done = resolve;
        }),
    },
  });
  const task = service.action({ key: 'besluit', approved: true, id: 'test' });
  assert.equal(service.busy(), true);
  done('klaar');
  assert.equal(await task, 'klaar');
  assert.equal(service.busy(), false);
});
test('Eerste start verplicht de lokale keuze zonder verplichte cloud', async (t) => {
  const { open, log } = fixture(t);
  const api = open();
  assert.equal((await api.action({ key: 'status' })).first, true);
  for (const local of [false, null, undefined, '', 'ja'])
    assert.throws(() => clean({ local, allowed: [], providers: [] }));
  assert.throws(() => clean({ local: 'nu', allowed: ['fable-all'], providers: [] }));
  assert.throws(() => clean({ local: 'later', allowed: [], providers: ['anders'] }));
  const first = await api.action({
    key: 'save',
    items: { local: 'later', allowed: [], providers: [] },
  });
  assert.equal(first.first, false);
  assert.equal((await open().action({ key: 'status' })).first, false);
  assert.deepEqual(log, []);
  await api.action({ key: 'download' });
  assert.deepEqual(log, ['install-extras', 'download']);
});
test('Alle vier tegelijk, instellingen zonder gegevens van accounts', async (t) => {
  const { open, log, dir } = fixture(t);
  const api = open();
  const providers = ['codex', 'pilot', 'gemini', 'claude'];
  await api.action({
    key: 'save',
    items: { local: 'nu', providers, allowed: ['opus', 'fable'], extra: 'onbekend' },
  });
  assert.deepEqual(log, ['install-extras', 'download']);
  assert.deepEqual((await open().action({ key: 'status' })).settings.providers, providers);
  assert.ok(!fs.readFileSync(path.join(dir, 'eerste-start.json'), 'utf8').includes('onbekend'));
  assert.throws(() => api.permit('Claude · Fable 5.2'));
  assert.throws(() => api.permit('GitHub Copilot · claude-fable'));
});
test('Ook het team houdt rekening met uitgeschakelde koppelingen en pauzes', async (t) => {
  const api = fixture(t).open();
  await api.action({ key: 'save', items: { local: 'later', providers: ['gemini'], allowed: [] } });
  const v = await api.filter({
    families: [
      { id: 'codex', enabled: true, models: ['gpt-6.1-sol'] },
      {
        id: 'gemini',
        enabled: true,
        models: ['Gemini', 'Gemini 4 Hydrogen'],
        paused: ['Gemini 4 Hydrogen'],
      },
      { id: 'local', enabled: true, models: ['Qwen 3 4B'] },
      { id: 'pilot', enabled: true, models: ['GitHub Copilot'] },
    ],
  });
  assert.deepEqual(v.models, ['Gemini', 'Qwen 3 4B']);
  assert.throws(() => api.permit('GitHub Copilot'));
  api.permit('Gemini');
  api.permit('Qwen 3 4B');
});
