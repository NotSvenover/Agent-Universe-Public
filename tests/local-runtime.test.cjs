const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { create, budget } = require('../src/ai/local-runtime.cjs');
function fixture(t) {
  let time = 0,
    disk = 1,
    mem = 18,
    children = [],
    requests = [];
  const service = create({
    now: () => time,
    probe: async () => disk,
    resources: () => [32, mem, 12],
    spawn: () => {
      const child = Object.assign(new EventEmitter(), {
        connected: true,
        kill() {
          this.killed = true;
          this.connected = false;
          this.emit('exit');
        },
        send(m) {
          requests.push(m.key);
          if (!m.hang) setImmediate(() => this.emit('message', { output: m.input }));
        },
      });
      children.push(child);
      return child;
    },
  });
  t.after(() => service.close());
  return {
    service,
    children,
    requests,
    set: (ms, d = 1, m = 18) => {
      time = ms;
      disk = d;
      mem = m;
    },
    run: (key, input = 'ok', signal = new AbortController().signal, hang = false) =>
      service.generate({ key, input, hang }, signal),
  };
}
test('Hardware en schijfdruk begrenzen lokale taken onafhankelijk van de chatstand', () => {
  assert.equal(budget(8, 3, 4, 0).capacity, 1);
  assert.equal(budget(32, 14, 12, 95).capacity, 1);
  assert.equal(budget(32, 14, 12, 20).capacity, 2);
  assert.equal(budget(32, 2, 12, null).idle, 0);
});
test('Gelijktijdige aanvragen voor één model gebruiken één proces, losstaande antwoorden en vrijgave na rust', async (t) => {
  const { service, children, run, set } = fixture(t);
  const responses = await Promise.all([run('a', 'eerste'), run('a', 'tweede')]);
  assert.deepEqual(
    responses.map((r) => r.output),
    ['eerste', 'tweede'],
  );
  assert.equal(children.length, 1);
  assert.equal(service.stats().hits, 1);
  set(181000);
  service.trim();
  assert.ok(children[0].killed);
  assert.equal(service.stats().resident, 0);
});
test('Annuleren stopt uitsluitend de eigen worker en lage RAM-ruimte ruimt de cache op', async (t) => {
  const { service, run, set, children } = fixture(t);
  const ctrl = new AbortController();
  const stalled = run('x', 'x', ctrl.signal, true);
  await new Promise((resolve) => setImmediate(resolve));
  await run('y');
  ctrl.abort();
  await assert.rejects(stalled, /abort/i);
  assert.ok(children[0].killed);
  assert.equal(service.stats().resident, 1);
  set(20000, 0, 1);
  service.trim();
  assert.equal(service.stats().resident, 0);
});
test('Hoge schijfdruk remt nieuwe starts, afbreken tijdens wachten laadt niets', async (t) => {
  const { run, set, children } = fixture(t);
  set(0, 98);
  await assert.rejects(run('a', 'hi', AbortSignal.timeout(60)), /abort/i);
  assert.equal(children.length, 0);
});
test('Ollama krijgt een hardwareafhankelijke bewaartijd', async (t) => {
  const { service, set } = fixture(t);
  const ask = () => service.ollama('a', new AbortController().signal, (x) => x);
  assert.equal(await ask(), '180s');
  set(16000, 0, 1);
  assert.equal(await ask(), 0);
});
