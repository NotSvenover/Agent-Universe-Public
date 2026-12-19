const APP_ROOT = require('./root.cjs');
const fs = require('node:fs'),
  path = require('node:path');
const { fork, execFile } = require('node:child_process');
const run = require('node:util').promisify(execFile);
const loader = String.raw`require('node:vm').runInThisContext(require('node:fs').readFileSync('Bijwerken.cmd','utf8').replace(/^.*?\/\/ NODE\r?\n/s,''))`;
const shaPattern = /^[a-f0-9]{40}$/;
const cache = new Map();
async function download(root, sha) {
  if (sha && !shaPattern.test(sha)) throw Error('Ongeldige versie.');
  let output;
  try {
    const flag = sha ? '--app-apply=' + sha : '--app-check';
    const result = await run(process.execPath, ['-e', loader, '--', flag], {
      cwd: root,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    });
    output = result.stdout;
  } catch (error) {
    const msg = error.stderr?.match(/^Bijwerken gestopt\. ([^\r\n]{1,250})/m)?.[1];
    throw Error(
      msg && !/Command failed|https?:|[\\/]/i.test(msg)
        ? msg
        : 'GitHub is niet bereikbaar of de installatie wijkt af. Probeer het later opnieuw.',
    );
  }
  const summary = output.match(/^UNIVERSE_UPDATE (.+)$/m);
  if (!summary) throw Error('Geen geldig resultaat van de updatecontrole.');
  const result = JSON.parse(summary[1]);
  if (
    !shaPattern.test(result.sha) ||
    typeof result.pending !== 'boolean' ||
    (sha && result.sha !== sha)
  )
    throw Error('Controleer de versie opnieuw.');
  return result;
}
function signature(root) {
  const digest = require('node:crypto').createHash('sha256');
  function walk(dir) {
    const folder = path.join(root, dir);
    if (!fs.existsSync(folder) || fs.lstatSync(folder).isSymbolicLink()) return;
    for (const item of fs
      .readdirSync(folder, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))) {
      const name = dir + '/' + item.name;
      if (item.isDirectory() && item.name !== 'node_modules') walk(name);
      else if (item.isFile() && /\.(?:cjs|js|mjs|html|css)$/.test(item.name)) {
        const data = fs.readFileSync(path.join(root, name));
        digest.update(name + '\0' + data.length + '\0').update(data);
      }
    }
  }
  walk('src');
  walk('ui');
  return digest.digest('hex');
}
function onDisk(root) {
  return fs.readFileSync(path.join(root, 'VERSIES.md'), 'utf8').match(/^## (v[\d.]+)/m)?.[1] || '';
}
async function check(
  { root, appVersion, generation, blocked, loaded, fetchUpdate = download },
  key = 'status',
) {
  if (!['check', 'status', 'auto'].includes(key)) throw Error('Onbekende updateactie.');
  const installed = onDisk(root);
  const base = { appVersion, generation };
  if (installed && installed !== appVersion) {
    return {
      ...base,
      kind: 'local',
      pending: true,
      version: installed,
      target: 'local-' + installed,
      blocked: blocked(),
    };
  }
  if (loaded) {
    const current = signature(root);
    if (current !== loaded)
      return {
        ...base,
        kind: 'local',
        pending: true,
        version: installed,
        target: 'local-code-' + current,
        blocked: blocked(),
        message: 'Lokale wijzigingen staan klaar. Laad ze om de nieuwe code te gebruiken.',
      };
  }
  let entry = cache.get(root);
  const age = Date.now() - (entry?.at || 0);
  if (!entry?.work && (key === 'check' || (key === 'auto' && age > 1800000))) {
    entry = { at: Date.now() };
    cache.set(root, entry);
    entry.work = fetchUpdate(root)
      .then(
        (info) => {
          entry.info = info;
        },
        (e) => {
          entry.message = e.message;
        },
      )
      .finally(() => {
        entry.work = null;
      });
  }
  if (entry?.work) await entry.work;
  const info = entry?.info,
    pending = !!info?.pending;
  return {
    ...base,
    kind: 'github',
    pending,
    version: pending ? info.version || info.sha.slice(0, 7) : installed,
    target: pending ? 'github-' + info.sha : '',
    zip: info?.zip,
    count: info?.count,
    blocked: blocked(),
    message: entry?.message,
    at: entry?.at,
  };
}
async function install(context, id) {
  const state = await check(context);
  if (!state.pending || state.target !== id || state.blocked)
    throw Error(state.blocked || 'Controleer de versie opnieuw.');
  if (state.kind === 'github') {
    const sha = id.slice(7);
    if (!shaPattern.test(sha)) throw Error('Ongeldige versie.');
    try {
      await (context.fetchUpdate || download)(context.root, sha);
    } finally {
      cache.delete(context.root);
    }
  }
  const blocked = context.blocked();
  if (blocked) throw Error(blocked);
}
// Only the application that received an explicit update request can relinquish its port.
// If the replacement fails to boot, the same server resumes listening on the same origin.
function handover(server, url, restore) {
  const port = Number(url.port);
  // A polling tab can keep using an existing socket during the handover.
  const drain = setTimeout(() => server.closeAllConnections?.(), 2000);
  drain.unref();
  server.close(() => {
    clearTimeout(drain);
    let child,
      done = false;
    const recover = () => {
      if (done) return;
      done = true;
      server.listen(port, '127.0.0.1', restore);
    };
    try {
      child = fork(path.join(APP_ROOT, 'universe.cjs'), ['--handover'], {
        cwd: APP_ROOT,
        windowsHide: true,
        detached: true,
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      });
      child.once('error', recover);
      child.once('exit', recover);
      child.once('message', (m) => {
        if (done || m?.ready !== true) return;
        done = true;
        child.disconnect();
        child.unref();
        process.exit(0);
      });
    } catch {
      recover();
    }
  });
  server.closeIdleConnections();
}
module.exports = { check, install, handover, signature };
