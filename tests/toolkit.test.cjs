const test = require('node:test'),
  assert = require('node:assert/strict');
const t = require('../src/chat/toolkit.cjs');
test('Catalogus zoekt alleen op regels met alle zoektermen', () => {
  const data = '| `ui` | debug with JS | safe |\n| `debug` | JS | safe |\n| `test` | JS | safe |';
  const results = t.catalog(data, 'debug JS');
  assert.ok(results.trim().startsWith('`debug`'));
  assert.ok(!results.includes('`test`'));
});
test('Documentatie stuurt alleen de expliciete opdracht naar de vaste server', async () => {
  const result = await t.docs('/react/react cleanup', async (url, opts) => {
    assert.equal(url, 'https://mcp.context7.com/mcp');
    assert.deepEqual(JSON.parse(opts.body).params.arguments, {
      query: 'cleanup',
      libraryId: '/react/react',
    });
    return {
      ok: true,
      text: async () => 'event: message\ndata: {"result":{"content":[{"text":"ok"}]}}\n',
    };
  });
  assert.equal(result, 'ok');
  await assert.rejects(t.docs('x'), /context7/);
  assert.equal(await t.convert('missing', 'exe'), '');
});
