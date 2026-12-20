const test = require('node:test');
const assert = require('node:assert/strict');
const { dispatch } = require('../src/core/native-channel.cjs');
const url = new URL('http://localhost/desktop');
test('Desktop geeft alleen vertrouwde headers en de originele bytes door', async () => {
  const reply = await dispatch(
    async (req, res) => {
      assert.equal(req.headers.host, url.host);
      assert.equal(req.headers['x-filename'], 'a.txt');
      assert.equal(req.headers.origin, url.origin);
      assert.equal(req.headers.cookie, undefined);
      assert.equal(req.headers['content-length'], '3');
      res.statusCode = 201;
      res.setHeader('X-Test', 'ok');
      for await (const bytes of req) res.end(bytes);
    },
    url,
    {
      method: 'POST',
      path: '/desktop/action',
      headers: { 'x-filename': 'a.txt', host: 'other', origin: 'other', cookie: 'no' },
      body: Buffer.from('abc'),
    },
  );
  assert.equal(reply.status, 201);
  assert.equal(reply.headers['x-test'], 'ok');
  assert.equal(reply.body.toString(), 'abc');
});
test('Desktop weigert onbekende routes en methodes', async () => {
  for (const [method, path] of [
    ['GET', '/desktop2'],
    ['GET', '/other'],
    ['DELETE', '/desktop'],
  ])
    await assert.rejects(dispatch(null, url, { method, path }), /Ongeldige/);
});
