const APP_ROOT = require('./root.cjs');
const fs = require('node:fs'),
  path = require('node:path');
const { fork, execFile } = require('node:child_process');
const run = require('node:util').promisify(execFile);
const loader = String.raw`require('node:vm').runInThisContext(require('node:fs').readFileSync('Bijwerken.cmd','utf8').replace(/^.*?\/\/ NODE\r?\n/s,''))`;
const shaPattern = /^[a-f0-9]{40}$/;
const cache = new Map();
const loadedSignatures = new Map([[APP_ROOT, signature(APP_ROOT)]]);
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
function signature(root, snapshot) {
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
        if (snapshot) snapshot.set(name, data);
        digest.update(name + '\0' + data.length + '\0').update(data);
      }
    }
  }
  walk('src');
  walk('ui');
  walk('providers');
  for(const name of ['universe.cjs','package.json']){
    const file=path.join(root,name);
    if(!fs.lstatSync(file,{throwIfNoEntry:false})?.isFile())continue;
    const data=fs.readFileSync(file);
    if(snapshot)snapshot.set(name,data);
    digest.update(name+'\0'+data.length+'\0').update(data);
  }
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
  const current = signature(root);
  const baseline = loaded || loadedSignatures.get(root) || current;
  if (!loadedSignatures.has(root)) loadedSignatures.set(root, baseline);
  if (current !== baseline) {
    return {
      ...base,
      kind: 'local',
      pending: true,
      version: installed,
      target: 'local-code-' + current,
      blocked: blocked(),
      message: 'Lokale wijzigingen staan klaar. Laad ze om de nieuwe code te gebruiken.',
      force: true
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
  if (entry?.work) {
    await entry.work;
    if (onDisk(root) !== installed || signature(root) !== baseline)
      return check({ root, appVersion, generation, blocked, loaded: baseline, fetchUpdate }, 'status');
  }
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
  const busy = context.blocked();
  if (busy) throw Error(busy);
  const state = await check(context);
  if (!state.pending || state.target !== id || state.blocked)
    throw Error(state.blocked || 'Controleer de versie opnieuw.');
  if (state.kind === 'github') {
    const sha = id.slice(7);
    if (!shaPattern.test(sha)) throw Error('Ongeldige versie.');
    const root = context.root;
    const backup = new Map();
    const versionFile = path.join(root, 'VERSIES.md');
    if (fs.lstatSync(versionFile).isSymbolicLink()) throw Error('Ongeldig versiebestand.');
    backup.set('VERSIES.md', fs.readFileSync(versionFile));
    const current = signature(root, backup);
    if (current !== (context.loaded || loadedSignatures.get(root)) || onDisk(root) !== context.appVersion)
      throw Error('Controleer de versie opnieuw.');
    const reason = context.blocked();
    if (reason) throw Error(reason);
    const rollback=(error,installed=false)=>{
      let failed = false;
      const after=new Map();
      signature(root,after);
      for(const name of after.keys()){
        if(!installed||backup.has(name))continue;
        const target=path.join(root,'.rollback-'+sha+'-'+require('node:crypto').randomUUID(),name);
        fs.mkdirSync(path.dirname(target),{recursive:true});
        fs.renameSync(path.join(root,name),target);
      }
      for (const [name, data] of backup) {
        try {
          const parts = name.split('/');
          let file = root;
          for (const part of parts) {
            file = path.join(file, part);
            const stat = fs.lstatSync(file, { throwIfNoEntry: false });
            if (stat?.isSymbolicLink()) throw Error('Ongeldig herstelpad.');
          }
          const stat = fs.lstatSync(file, { throwIfNoEntry: false });
          if (stat && (!stat.isFile() || stat.nlink !== 1)) throw Error('Ongeldig herstelbestand.');
          if (stat && fs.readFileSync(file).equals(data)) continue;
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, data, { flag: stat ? 'w' : 'wx' });
        } catch { failed = true; }
      }
      try {
        if (signature(root) !== current || !fs.readFileSync(versionFile).equals(backup.get('VERSIES.md')))
          failed = true;
      } catch { failed = true; }
      if (failed) throw Error('Bijwerken mislukt. De reservekopie kon niet volledig worden teruggezet.', { cause: error });
    };
    try {
      await (context.fetchUpdate || download)(root,sha);
      const installed=signature(root), version=onDisk(root);
      context.undoInstall=()=>{
        if(signature(root)!==installed || onDisk(root)!==version)throw Error('Bestanden gewijzigd sinds de installatie.');
        rollback(Error('Herstart mislukt.'),true);
      };
    } catch(error) {
      rollback(error);
      throw error;
    } finally {
      cache.delete(root);
    }
  }
  const blocked = context.blocked();
  if (blocked) throw Error(blocked);
}
function handover(server, url, restore, undoInstall) {
  const port = Number(url.port);
  const drain = setTimeout(() => server.closeAllConnections?.(), 2000);
  drain.unref();
  server.close(() => {
    clearTimeout(drain);
    let child, done = false;
    const recover = () => {
      if (done) return;
      done = true;
      try{undoInstall?.()}catch(e){console.error(e.message)}
      server.listen(port, '127.0.0.1', restore);
    };
    try {
      const logPath = path.join(APP_ROOT, 'update-error.log');
      child = fork(path.join(APP_ROOT, 'universe.cjs'), ['--handover'], {
        cwd: APP_ROOT,
        windowsHide: true,
        detached: true,
        stdio: ['ignore', 'ignore', 'pipe', 'ipc']
      });
      child.stderr.pipe(fs.createWriteStream(logPath));
      child.once('error', recover);
      child.once('exit', (code) => {
        if (!done) {
          try{if (fs.existsSync(logPath)) fs.renameSync(logPath, path.join(APP_ROOT, 'rollback.log'));}catch{}
          recover();
        }
      });
      child.once('message', (m) => {
        if (done || m?.ready !== true) return;
        done = true;
        child.disconnect();
        child.unref();
        process.exit(0);
      });
    } catch { recover(); }
  });
  server.closeIdleConnections();
}
module.exports = { check, install, handover, signature };
