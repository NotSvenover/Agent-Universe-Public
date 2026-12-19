const APP_ROOT = require('../src/core/root.cjs');
const test = require('node:test'),
  assert = require('node:assert/strict');
const setup = require('../src/ai/provider-setup.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
function fresh(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-setup-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  for (const suffix of ['', 'codex']) {
    const dir = path.join(base, 'providers', suffix);
    fs.mkdirSync(dir, { recursive: true });
    for (const name of ['package.json', 'package-lock.json'])
      fs.copyFileSync(path.join(APP_ROOT, 'providers', suffix, name), path.join(dir, name));
  }
  return base;
}
const tick = () => new Promise((r) => setImmediate(r));
test('Only fixed browser authorizations are accepted, with no executable or URL from a request', async (t) => {
  const base = fresh(t),
    calls = [];
  const current = setup.create({
    base,
    runtime: () => ({ file: 'node', args: ['codex.js'] }),
    execute: async (...args) => calls.push(args),
  });
  assert.throws(() => current.start('login-pilot'));
  assert.throws(() => current.start('login-codex --with-token'));
  assert.throws(() => current.start('https://example.com'));
  assert.equal(current.start('login-codex').busy, true);
  assert.throws(() => current.start('login-codex'));
  await tick();
  assert.equal(current.status().ok, true);
  assert.deepEqual(calls[0].slice(0, 2), ['node', ['codex.js', 'login']]);
  assert.ok(!JSON.stringify(current.status()).includes(base));
  const extras = path.join(base, 'providers/node_modules');
  for (const name of [
    '@github/copilot-win32-' + (process.arch === 'arm64' ? 'arm64' : 'x64') + '/copilot.exe',
    '@microsoft/copilot-sdk/package.json',
  ]) {
    fs.mkdirSync(path.dirname(path.join(extras, name)), { recursive: true });
    fs.writeFileSync(path.join(extras, name), 'test');
  }
  current.start('login-pilot');
  await tick();
  assert.deepEqual(calls[1][1], ['login', '--web-flow', '--host', 'https://github.com']);
});
test('Interrupted package installation exposes no subprocess output and leaves a working installation alone', async (t) => {
  const base = fresh(t),
    calls = [];
  const api = setup.create({
    base,
    npm: 'npm-cli.js',
    runtime: () => null,
    execute: async (file, args) => {
      calls.push(args);
      throw Error('private command output');
    },
  });
  api.start('install-extras');
  await tick();
  assert.equal(api.status().ok, false);
  assert.doesNotMatch(api.status().message, /private/);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].includes('--ignore-scripts'));
  const dir = path.join(base, 'providers');
  assert.ok(!fs.readdirSync(dir).some((s) => s.startsWith('.universe-install')));
  fs.mkdirSync(path.join(dir, 'node_modules'));
  const sentinel = path.join(dir, 'node_modules/keep');
  fs.writeFileSync(sentinel, 'test');
  api.start('install-extras');
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(fs.readFileSync(sentinel, 'utf8'), 'test');
});
