const test = require('node:test');
const assert = require('node:assert/strict');
const { parse, create, probe } = require('../src/ai/claude-code.cjs');
const rows = [
  { value: 'default', description: 'Default Opus 5.5' },
  { value: 'opus', description: 'Opus 5.5 · standaard' },
  { value: 'fable', description: 'Fable 5.1 · sterk' },
  { value: 'claude-fable-5-2', displayName: 'Fable' },
  { value: 'sonnet', description: 'onbekend' },
  { value: 'anders', description: 'Opus 5.5' },
];
function fixture() {
  const opt = { providers: ['claude'], allowed: ['opus', 'fable'] };
  const counters = { tokens() {}, record: (_name, fn) => fn() };
  const calls = [];
  let time = 0;
  const api = create({
    detect: () => true,
    options: () => opt,
    counters,
    now: () => time,
    inspect: async () => ({ models: parse(rows), linked: true }),
    execute: async (file, args, input) => {
      calls.push({ args, input });
      return JSON.stringify({ result: 'Goed' });
    },
  });
  return {
    api,
    calls,
    opt,
    later() {
      time += 91000;
    },
  };
}
test('Claude leest de echte versie en negeert de standaardalias', async () => {
  const data = await probe('test', async (file, args) => {
    if (args[0] === 'auth')
      return JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', email: 'niet tonen' });
    return JSON.stringify({
      type: 'control_response',
      response: { request_id: 'models', subtype: 'success', response: { models: rows } },
    });
  });
  assert.equal(data.linked, true);
  assert.deepEqual(
    data.models.map((m) => m.id),
    ['claude-opus-5-5', 'claude-fable-5-1', 'claude-fable-5-2'],
  );
  assert.ok(!JSON.stringify(data).includes('niet tonen'));
});
test('Opus kan direct mee, ook de oude Claude-route kiest nooit Fable', async () => {
  const { api, calls, opt } = fixture();
  assert.deepEqual((await api.family()).models, ['Claude · Opus 5.5']);
  assert.equal(await api.generate('Claude · Opus 5.5', 'vraag'), 'Goed');
  assert.equal(await api.generate('Claude', 'vraag'), 'Goed');
  const args = calls[0].args;
  assert.equal(args[args.indexOf('--model') + 1], 'claude-opus-5-5');
  assert.deepEqual(JSON.parse(args[args.indexOf('--settings') + 1]).fallbackModel, []);
  await assert.rejects(api.generate('Claude · Fable 5.2', 'vraag'));
  opt.allowed = ['fable'];
  await assert.rejects(api.generate('Claude', 'vraag'));
  assert.equal(calls.length, 2);
});
test('Fable krijgt één goedgekeurde opdracht, ook bij dubbelklikken', async () => {
  const { api, calls, later, opt } = fixture();
  const ask = () => api.prepare('Claude · Fable 5.2', 'exact deze vraag');
  let a = await ask();
  await api.decide(a.ticket, false);
  await assert.rejects(api.decide(a.ticket, true));
  a = await ask();
  later();
  await assert.rejects(api.decide(a.ticket, true));
  a = await ask();
  opt.allowed = ['opus'];
  await assert.rejects(api.decide(a.ticket, true));
  assert.equal(calls.length, 0);
  opt.allowed.push('fable');
  a = await ask();
  const both = await Promise.allSettled([api.decide(a.ticket, true), api.decide(a.ticket, true)]);
  assert.equal(both.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].input, 'exact deze vraag');
  assert.ok(calls[0].args.includes('claude-fable-5-2'));
});
test('Een installatie zonder aanmelding start geen enkel Claude-model', async () => {
  const api = create({
    options: () => ({ providers: ['claude'], allowed: ['opus'] }),
    detect: () => null,
  });
  assert.equal((await api.family()).enabled, false);
  await assert.rejects(api.generate('Claude · Opus 5.5', 'geen login'));
});
