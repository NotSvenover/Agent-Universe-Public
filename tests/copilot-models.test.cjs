const test = require('node:test'),
  assert = require('node:assert/strict');
const model = require('../src/ai/copilot-models.cjs');
test('De Copilot-statuscontrole laadt de modelregels en levert Auto aan Universe', async (t) => {
  // Exercise the real probe entry point without needing the optional SDK or a GitHub login.
  const sdk = `export class CopilotClient {
    async start() {}
    rpc = { account: { getQuota: async () => ({ quotaSnapshots: { chat: { hasQuota: true } } }) } };
    async listModels() { return [{ id: 'auto' }, { id: 'paid', billing: { multiplier: 1 } }]; }
    async stop() {}
  }`;
  const hooks = require('node:module').registerHooks({
    resolve(name, context, next) {
      if (name === '@microsoft/copilot-sdk')
        return { url: 'data:text/javascript,' + encodeURIComponent(sdk), shortCircuit: true };
      return next(name, context);
    },
  });
  t.after(() => hooks.deregister());
  const log = t.mock.method(console, 'log', () => {});
  await import('../providers/limits.mjs');
  assert.equal(log.mock.callCount(), 1);
  const status = JSON.parse(log.mock.calls[0].arguments[0]);
  assert.deepEqual(model.choices(status), ['GitHub Copilot']);
  assert.ok(model.capacity(status.chat));
});

test('Copilot toont Auto eenmaal en accepteert uitsluitend bevestigde gratis modelopties', () => {
  const entries = [
    { id: 'auto' },
    { id: 'free', billing: { multiplier: 0 } },
    {
      id: 'duplicates',
      billing: { tokenPrices: { inputPrice: 0, outputPrice: 0, cacheWritePrice: 1 } },
    },
    { id: 'paid', billing: { multiplier: 1 } },
    { id: 'disabled', policy: { state: 'disabled' }, billing: { multiplier: 0 } },
    { id: 'unknown' },
    { id: '--flags', billing: { multiplier: 0 } },
    { id: 'custom', customModel: {}, billing: { multiplier: 0 } },
    { id: 'token-free', billing: { tokenPrices: { inputPrice: 0, outputPrice: 0 } } },
  ];
  const account = {
    chat: { hasQuota: true },
    noCostModels: entries.filter(model.freeSlot).map((m) => m.id),
  };
  assert.deepEqual(model.choices(account), [
    'GitHub Copilot',
    'GitHub Copilot · free',
    'GitHub Copilot · token-free',
  ]);
  assert.deepEqual(model.flags('GitHub Copilot · free', account), ['--model', 'free']);
  assert.deepEqual(model.flags('GitHub Copilot', account), ['--model', 'auto']);
  assert.deepEqual(model.choices({ chat: {}, models: ['auto', 'paid'] }), ['GitHub Copilot']);
  assert.throws(() => model.flags('GitHub Copilot · paid', account));
  assert.throws(() => model.flags('GitHub Copilot · --extra-flag', account));
  for (const chat of [
    { hasQuota: false },
    { remainingPercentage: 0 },
    { usedRequests: 100, entitlementRequests: 100 },
  ])
    assert.throws(() => model.flags('GitHub Copilot', { ...account, chat }));
  assert.ok(model.capacity({ isUnlimitedEntitlement: true, remainingPercentage: 0 }));
});
