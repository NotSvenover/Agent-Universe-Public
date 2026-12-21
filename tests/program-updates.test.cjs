const APP_ROOT = require('../src/core/root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const crypto = require('node:crypto');
const updates = require('../src/core/program-updates.cjs');
const sha = 'a'.repeat(40);
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-update-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const version = (v) => fs.writeFileSync(path.join(root, 'VERSIES.md'), '## ' + v + '\n');
  version('v1.0.0');
  const calls = [];
  const ctx = {
    root,
    appVersion: 'v1.0.0',
    generation: 'a',
    blocked: () => '',
    fetchUpdate: async (dir, target) => {
      assert.equal(dir, root);
      calls.push(target);
      return { pending: true, sha, version: 'v2.0.0' };
    },
  };
  return { ctx, calls, version };
}
test('Checking is read-only and concurrent checks reuse one result. Installing requires the exact target.', async (t) => {
  const { ctx, calls } = fixture(t);
  const [a, b] = await Promise.all([updates.check(ctx, 'auto'), updates.check(ctx, 'check')]);
  assert.equal(a.target, b.target);
  assert.deepEqual(calls, [undefined]);
  await assert.rejects(updates.install(ctx, 'github-' + 'b'.repeat(40)));
  await assert.rejects(updates.install(ctx, 'local-v1.0.0'));
  assert.equal(calls.length, 1);
  await updates.install(ctx, a.target);
  assert.deepEqual(calls, [undefined, sha]);
  await assert.rejects(updates.install(ctx, a.target));
});
test('A local release takes priority and the busy gate is checked again on click', async (t) => {
  const { ctx, calls, version } = fixture(t);
  const remote = await updates.check(ctx, 'check');
  version('v1.0.1');
  const saved = await updates.check(ctx, 'auto');
  assert.equal(saved.kind, 'local');
  await assert.rejects(updates.install(ctx, remote.target));
  ctx.blocked = () => 'Er loopt nog een opdracht.';
  await assert.rejects(updates.install(ctx, saved.target), /opdracht/);
  ctx.blocked = () => '';
  await updates.install(ctx, saved.target);
  assert.equal(calls.length, 1);
});
test('Offline or failed checks never leave a stale update enabled', async (t) => {
  const { ctx } = fixture(t);
  const old = await updates.check(ctx, 'auto');
  ctx.fetchUpdate = async () => {
    throw Error('offline');
  };
  const info = await updates.check(ctx, 'check');
  assert.equal(info.pending, false);
  assert.equal(info.message, 'offline');
  await assert.rejects(updates.install(ctx, old.target));
});

// Run the actual ZIP updater against an in-memory response set. No network or provider access.
test('ZIP updates verify the selected commit and skip locally edited files', async (t) => {
  const {
    ctx: { root },
  } = fixture(t);
  const name = 'universe.cjs',
    dest = path.join(root, name),
    old = 'old version',
    next = 'updated version';
  const gitHash = (s) =>
    crypto
      .createHash('sha1')
      .update('blob ' + s.length + '\0' + s)
      .digest('hex');
  const list = (content) => ({
    tree: [{ type: 'blob', path: name, mode: '100644', sha: gitHash(content) }],
  });
  const files = {
    'commits/main': { sha },
    ['git/trees/' + sha + '?recursive=1']: list(next),
    'git/trees/v1.0.0?recursive=1': list(old),
  };
  const previous = files['git/trees/v1.0.0?recursive=1'].tree;
  for (const f of ['memory.html', 'custom.cjs', 'Projecten/example.cjs'])
    previous.push({ type: 'blob', path: f, mode: '100644', sha: gitHash(old) });
  fs.writeFileSync(path.join(root, 'memory.html'), old);
  fs.writeFileSync(path.join(root, 'custom.cjs'), 'my own version');
  fs.mkdirSync(path.join(root, 'Projecten'));
  fs.writeFileSync(path.join(root, 'Projecten', 'example.cjs'), old);
  const updater = fs
    .readFileSync(path.join(APP_ROOT, 'Bijwerken.cmd'), 'utf8')
    .replace(/^.*?\/\/ NODE\r?\n/s, '');
  fs.writeFileSync(path.join(root, 'Start Universe.cmd'), '');
  fs.writeFileSync(path.join(root, 'Bijwerken.cmd'), updater);
  const run = async (flag) => {
    const stub =
      'global.fetch=async url=>({ok:true,arrayBuffer:async()=>Buffer.from(url.endsWith("/universe.cjs")?' +
      JSON.stringify(next) +
      ':JSON.stringify(' +
      JSON.stringify(files) +
      '[url.split("Agent-Universe-Public/")[1]]))});';
    const result = require('node:child_process').spawnSync(
      process.execPath,
      ['-e', stub + updater, '--', flag],
      {
        cwd: root,
        windowsHide: true,
        env: { ...process.env, LOCALAPPDATA: root },
        encoding: 'utf8',
      },
    );
    return { errors: [result.stderr], log: [result.stdout] };
  };
  fs.writeFileSync(dest, 'local edit');
  assert.match((await run('--app-check')).errors.join(), /Eigen wijzigingen/);
  assert.equal(fs.readFileSync(dest, 'utf8'), 'local edit');
  fs.writeFileSync(dest, old);
  assert.match((await run('--app-apply=' + 'b'.repeat(40))).errors.join(), /veranderd/);
  assert.match((await run('--app-check')).log.join(), /UNIVERSE_UPDATE/);
  assert.equal(fs.readFileSync(dest, 'utf8'), old);
  assert.equal((await run('--app-apply=' + sha)).errors.join(), '');
  assert.equal(fs.readFileSync(dest, 'utf8'), next);
  const [backup] = fs.readdirSync(path.join(root, 'ClipverseUpdates'));
  assert.equal(fs.readFileSync(path.join(root, 'ClipverseUpdates', backup, name), 'utf8'), old);
  assert.equal(
    fs.readFileSync(path.join(root, 'ClipverseUpdates', backup, 'memory.html'), 'utf8'),
    old,
  );
  assert.equal(fs.existsSync(path.join(root, 'memory.html')), false);
  assert.equal(fs.readFileSync(path.join(root, 'custom.cjs'), 'utf8'), 'my own version');
  assert.equal(fs.readFileSync(path.join(root, 'Projecten', 'example.cjs'), 'utf8'), old);
});

test('Zelfde versie met gewijzigde broncode kan lokaal worden geladen zonder GitHub', async (t) => {
  const { ctx, calls } = fixture(t);
  const name = path.join(ctx.root, 'src', 'code.cjs');
  fs.mkdirSync(path.dirname(name));
  fs.writeFileSync(name, 'a');
  ctx.loaded = updates.signature(ctx.root);
  fs.writeFileSync(name, 'b');
  const r = await updates.check(ctx, 'auto');
  assert.equal(r.pending, true);
  assert.match(r.target, /^local-code-/);
  await updates.install(ctx, r.target);
  fs.writeFileSync(name, 'c');
  await assert.rejects(updates.install(ctx, r.target));
  ctx.loaded = updates.signature(ctx.root);
  assert.equal((await updates.check(ctx)).pending, false);
  assert.equal(calls.length, 0);
});

test('A Git installation already ahead of a cached GitHub release offers no downgrade', async (t) => {
  const {
    ctx: { root },
  } = fixture(t);
  const exec = (command, args) =>
    require('node:child_process')
      .execFileSync(command, args, { cwd: root, windowsHide: true, encoding: 'utf8' })
      .trim();
  const git = (...args) => exec('git', args);
  fs.writeFileSync(path.join(root, 'universe.cjs'), '');
  fs.writeFileSync(path.join(root, 'Start Universe.cmd'), '');
  git('init', '-b', 'main');
  const commit = () =>
    git(
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '--allow-empty',
      '-m',
      'test',
    );
  commit();
  const older = git('rev-parse', 'HEAD');
  commit();
  const updater = fs
    .readFileSync(path.join(APP_ROOT, 'Bijwerken.cmd'), 'utf8')
    .replace(/^.*?\/\/ NODE\r?\n/s, '');
  const stub =
    'global.fetch=async()=>({ok:true,arrayBuffer:async()=>Buffer.from(JSON.stringify({sha:"' +
    older +
    '"}))});';
  const output = exec(process.execPath, ['-e', stub + updater, '--', '--app-check']);
  assert.equal(JSON.parse(output.match(/UNIVERSE_UPDATE (.+)/)[1]).pending, false);
});
