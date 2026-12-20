const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const hash = (data) => crypto.createHash('sha256').update(data).digest('hex');
function digest({ jobs, rows, crew }) {
  return {
    jobs: jobs.length,
    rows: rows.length,
    jobHash: hash(JSON.stringify(jobs.sort())),
    rowHash: hash(JSON.stringify(rows.sort((a, b) => a[0].localeCompare(b[0])))),
    teamHash: hash(JSON.stringify(crew)),
  };
}
function rehearse(src, dest) {
  fs.mkdirSync(dest);
  const work = path.join(src, 'self-work');
  if (fs.existsSync(work) && !fs.lstatSync(work).isSymbolicLink()) {
    for (const j of fs.readdirSync(work, { withFileTypes: true })) {
      if (!j.isDirectory() || !/^[a-f0-9-]{36}$/.test(j.name)) continue;
      const dir = path.join(work, j.name, 'tests');
      if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) continue;
      for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!f.isFile() || !/^self-\d+-\d+\.test\.cjs$/.test(f.name)) continue;
        const to = path.join(dest, 'self-work', j.name, 'tests');
        fs.mkdirSync(to, { recursive: true });
        fs.copyFileSync(path.join(dir, f.name), path.join(to, f.name));
      }
    }
  }
  for (const name of [
    'missions-v2.json',
    'missions.json',
    'team-settings.json',
    'projects.json',
    'project-names.json',
    'brain-view.json',
    'brain-memory.json',
    'learning.json',
    'roblox-vault.json',
    'eerste-start.json',
    'routing.json',
  ]) {
    const from = path.join(src, name);
    if (!fs.existsSync(from)) continue;
    const data = fs.readFileSync(from);
    JSON.parse(data);
    fs.writeFileSync(path.join(dest, name), data, { flag: 'wx' });
  }
}

function reader(dir) {
  const file = path.join(dir, 'desktop-browser.json');
  const accept = (key, local) =>
    local
      ? /^universe(?:-view|-scene|\.chatDock|\.panel\.[\w-]+|\.atlas\.preferences)$/.test(key)
      : /^universe(?:-draft-[\w-]+|\.intake\.[\w-]+|\.learning\.open)$/.test(key);
  function save(data) {
    if (
      !data ||
      typeof data !== 'object' ||
      typeof data.id !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(data.id)
    )
      throw Error('Ongeldige browsergegevens');
    for (const store of ['local', 'session']) {
      if (!Array.isArray(data[store])) throw Error('Browsergegevens ontbreken');
      for (const [key, value] of data[store]) {
        if (typeof key !== 'string' || !accept(key, store === 'local') || typeof value !== 'string')
          throw Error('Ongeldige voorkeur');
      }
    }
    if (!Array.isArray(data.files)) throw Error('Bijlagen ontbreken');
    for (const f of data.files) {
      if (
        !/^[a-f0-9-]{36}$/.test(f.owner) ||
        !/^[a-f0-9-]{36}$/.test(f.id) ||
        typeof f.name !== 'string' ||
        typeof f.type !== 'string' ||
        !Number.isSafeInteger(f.size) ||
        fs.statSync(path.join(dir, 'transfer-' + f.id)).size !== f.size
      )
        throw Error('Bijlage ontbreekt');
    }
    const json = JSON.stringify(data);
    if (fs.existsSync(file)) {
      if (fs.readFileSync(file, 'utf8') === json) return;
      throw Error('Er staat nog een overdracht klaar. Open eerst de desktopapp.');
    }
    const tmp = file + '.' + crypto.randomUUID();
    fs.writeFileSync(tmp, json, { flag: 'wx', mode: 0o600 });
    if (fs.readFileSync(tmp, 'utf8') !== json) throw Error('Controle overdracht mislukt');
    fs.renameSync(tmp, file);
  }
  return {
    save,
    load: () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : null),
    async upload(req) {
      const id = crypto.randomUUID(),
        to = path.join(dir, 'transfer-' + id);
      const size = Number(req.headers['content-length']);
      if (!Number.isSafeInteger(size) || size < 0 || size > 104857600)
        throw Error('Ongeldige bijlage');
      const out = fs.openSync(to, 'wx', 0o600);
      let total = 0;
      try {
        for await (const chunk of req) {
          total += chunk.length;
          if (total > size) throw Error('Te groot');
          fs.writeFileSync(out, chunk);
        }
      } finally {
        fs.closeSync(out);
      }
      if (total !== size) throw Error('Onvolledige bijlage');
      return id;
    },
    bytes(id) {
      if (!/^[a-f0-9-]{36}$/.test(id) || !this.load()?.files.some((f) => f.id === id))
        throw Error('Onbekende bijlage');
      return fs.readFileSync(path.join(dir, 'transfer-' + id));
    },
    finish(id) {
      const data = this.load();
      if (!data || data.id !== id || !/^[a-f0-9-]{36}$/.test(id))
        throw Error('Controleer de overdracht');
      fs.renameSync(file, path.join(dir, 'desktop-import-' + id + '.json'));
    },
  };
}
function safeguard(dir) {
  const backup = path.join(dir, 'desktop-backup-v1');
  if (fs.existsSync(path.join(backup, 'complete.json'))) return;
  const temp = fs.mkdtempSync(path.join(dir, 'desktop-backup-'));
  const files = {};
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      !entry.isFile() ||
      !/\.(json|dpapi|txt)$/.test(entry.name) ||
      entry.name === 'universe-instance.json'
    )
      continue;
    const from = path.join(dir, entry.name),
      to = path.join(temp, entry.name);
    const b = fs.readFileSync(from);
    if (entry.name.endsWith('.json')) JSON.parse(b);
    fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
    files[entry.name] = hash(b);
    if (hash(fs.readFileSync(to)) !== files[entry.name])
      throw Error('De gegevens zijn gewijzigd. Probeer opnieuw.');
  }
  fs.writeFileSync(path.join(temp, 'complete.json'), JSON.stringify(files));
  fs.renameSync(temp, backup);
}
module.exports = { rehearse, digest, reader, safeguard };
