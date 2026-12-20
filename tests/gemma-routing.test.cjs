const test = require('node:test');
const assert = require('node:assert/strict');
const council = require('../src/ai/council.cjs');
const a = 'Gemma 4 26B · Google',
  b = 'Gemma 4 31B · Google',
  cx = 'gpt-6.3-astra';
const inventory = { models: [cx, 'Gemini', a, b, 'Qwen 3 4B'] };
function team(task, opts = {}, mode = 'auto', excluded = []) {
  const j = { task, ...opts };
  council.configure(j, { mode, excluded });
  return council.organize(j, inventory, j.council, !!opts.media);
}
test('Slim gebruikt Gemma voor gewone chat en kleine wijzigingen, Codex voor complexe code', () => {
  for (const opts of [{}, { edit: true }]) {
    const x = team('Kies een kleur', opts);
    assert.equal(x.leaders[0], a);
    assert.ok(x.team.some((t) => t.model === b));
    assert.ok(!x.team.some((t) => t.model === cx));
  }
  assert.equal(team('Refactor de multiplayer architectuur', { edit: true }).leaders[0], cx);
  assert.equal(team('Kies een kleur', {}, 'auto', [a]).leaders[0], b);
  assert.ok(!team('test', { media: ['img'] }).leaders.includes(a));
  assert.ok(team('test', { teamRequested: true }).team.some((t) => t.model === cx));
  assert.deepEqual(team('test', { preferred: 'Codex' }, 'one').leaders, [cx]);
  assert.deepEqual(team('test', {}, 'offline').leaders, ['Qwen 3 4B']);
});
