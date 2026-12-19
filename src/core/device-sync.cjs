const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { store, encrypt, decrypt } = require('./sync-store.cjs'),
  { scrub } = require('./vault.cjs'),
  { id } = require('./laptop.cjs');
const hash = (x) => crypto.createHash('sha256').update(x).digest('hex');
const valid = (name) =>
  /^(?:(?:lib|public|scripts|test)\/(?:[\w-]+\/)*)?[\w-][\w.-]*\.(?:js|cjs|mjs|css|html|py|md|ts|jsx|tsx|svg|json)$/i.test(
    name,
  ) &&
  !/(?:secret|credential|password|token|keyfile|session|cookie|\.env|private|\.sync-)/i.test(
    name,
  ) &&
  !/(^|\/)(?:aux|prn|nul|con|com\d|lpt\d)\./i.test(name);
function target(root, name) {
  if (!valid(name)) throw Error('Ongeldig bestand in synchronisatie.');
  let f = root;
  for (const part of name.split('/')) {
    f = path.join(f, part);
    const st = fs.lstatSync(f, { throwIfNoEntry: false });
    if (st && (st.isSymbolicLink() || (st.isFile() && st.nlink !== 1)))
      throw Error('Bestandskoppeling overgeslagen. Controleer ' + name);
  }
  return f;
}
function files(root) {
  const out = {};
  function visit(folder, depth) {
    if (depth > 6) return;
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const f = path.join(folder, entry.name),
        rel = path.relative(root, f).split(path.sep).join('/');
      if (entry.isSymbolicLink()) continue;
      if (
        entry.isDirectory() &&
        (depth > 0
          ? /^[\w-]+$/.test(entry.name) &&
            !['node_modules', 'data', 'build', 'dist'].includes(entry.name)
          : ['lib', 'public', 'scripts', 'test'].includes(entry.name))
      )
        visit(f, depth + 1);
      if (!entry.isFile() || !valid(rel) || fs.statSync(f).size > 1500000) continue;
      const buf = fs.readFileSync(target(root, rel)),
        str = buf.toString();
      if (
        !buf.equals(Buffer.from(str)) ||
        str.includes('\0') ||
        scrub(str) !== str ||
        /BEGIN .{0,30}PRIVATE KEY|(?:password|client_secret|api_key)["']?\s*[:=]\s*["'][^"']{10,}/i.test(
          str,
        )
      )
        continue;
      out[rel] = str;
    }
  }
  visit(root, 0);
  return out;
}
function message(j) {
  return {
    id: j.id,
    created: j.created,
    task: scrub(j.task),
    team: j.team.map((a) => ({
      name: scrub(a.name || 'Agent'),
      result: scrub(a.result || ''),
      model: a.model || 'Lokaal',
      stage: a.stage || 0,
      state: 'Klaar',
      role: 'Gesynchroniseerd gesprek',
    })),
  };
}
function create({ base, dir, allJobs, jobs, running, projects, save, vault, origin }) {
  const db = store(dir, origin),
    index = path.join(dir, 'device-index.json');
  let key = '',
    busy = false,
    info = { message: 'Koppel dit apparaat', conflicts: [] };
  try {
    key = vault.read('device');
  } catch {
    info.message = 'Windows kon de koppelcode niet openen.';
  }
  const state = () => ({ ...info, busy, enabled: !!key });
  const check = () => {
    const root = allJobs().find((j) => j.id === id);
    if (!root) throw Error('Haal eerst Clipverse op via GitHub.');
    require('../chat/chat.cjs').validate(root, base);
    if (fs.lstatSync(path.dirname(root.project)).isSymbolicLink())
      throw Error('Ongeldige projectmap.');
    if (
      running.size ||
      projects.state().waiting.length ||
      allJobs().some((j) => j.state === 'Bezig' || j.state === 'Gepauzeerd')
    )
      throw Error('Wacht op afronding van projecttaken.');
    return root.project;
  };
  async function run(pair) {
    if (busy) return state();
    busy = true;
    try {
      const root = check();
      const { head, buf } = await db.pull();
      if (pair === 'new' && head)
        throw Error('Er is al een cloudkopie. Gebruik de koppelcode van het eerste apparaat.');
      const secret = pair === 'new' ? crypto.randomBytes(32).toString('base64url') : pair || key;
      if (!/^[\w-]{43}$/.test(secret)) throw Error('Controleer de koppelcode.');
      if (!head && pair !== 'new') throw Error('Geen cloudkopie gevonden.');
      const cloud = head ? decrypt(buf, secret) : { version: 1, chats: {}, files: {} };
      check();
      const prior = fs.existsSync(index) ? JSON.parse(fs.readFileSync(index, 'utf8')) : {};
      const local = files(root),
        writes = [],
        conflicts = [],
        next = { ...prior };
      let changed = !head;
      for (const name of new Set([...Object.keys(local), ...Object.keys(cloud.files)])) {
        const a = local[name],
          b = cloud.files[name],
          old = prior[name],
          dest = target(root, name);
        if (a === undefined && fs.existsSync(dest)) {
          conflicts.push(name);
          continue;
        }
        if (a === undefined && old) {
          next[name] = old;
          continue;
        }
        if (a === b) {
          next[name] = hash(a);
          continue;
        }
        if (b === undefined || hash(b) === old) {
          cloud.files[name] = a;
          next[name] = hash(a);
          changed = true;
        } else if (a === undefined || hash(a) === old) {
          writes.push({ name, dest, b });
          next[name] = hash(b);
        } else {
          conflicts.push(name);
          const copy = path.join(dir, 'sync-conflicts', hash(b).slice(0, 12), name + '.txt');
          fs.mkdirSync(path.dirname(copy), { recursive: true });
          if (!fs.existsSync(copy)) fs.writeFileSync(copy, b, { flag: 'wx' });
        }
      }
      const existing = new Set(allJobs().map((j) => j.id));
      for (const j of jobs)
        if (j.rootId === id && j.state === 'Klaar' && !cloud.chats[j.id]) {
          cloud.chats[j.id] = message(j);
          changed = true;
        }
      const incoming = Object.values(cloud.chats)
        .filter((j) => !existing.has(j.id) && /^[a-f0-9-]{36}$/.test(j.id))
        .map((j) => ({ ...message(j), rootId: id, project: root, state: 'Klaar', edit: false }));
      if (changed) {
        if (Buffer.byteLength(JSON.stringify(cloud)) > 40000000)
          throw Error('Cloudkopie groter dan 40 MB.');
        if (!head) vault.write('device', secret);
        await db.push(head, encrypt(cloud, secret));
      }
      if (pair) {
        if (head) vault.write('device', secret);
        key = secret;
      }
      check();
      for (const { name, dest, b } of writes) {
        target(root, name);
        const current = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : undefined;
        if (current !== local[name]) throw Error('Wijziging tijdens ophalen. Nieuwe poging volgt.');
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        if (current !== undefined) {
          const backup = path.join(dir, 'sync-backups', hash(current).slice(0, 12), name + '.txt');
          fs.mkdirSync(path.dirname(backup), { recursive: true });
          if (!fs.existsSync(backup)) fs.writeFileSync(backup, current, { flag: 'wx' });
        }
        const tmp = dest + '.sync-' + crypto.randomUUID();
        fs.writeFileSync(tmp, b, { flag: 'wx' });
        fs.renameSync(tmp, dest);
      }
      if (incoming.length) {
        jobs.push(...incoming);
        jobs.sort((a, b) => (b.id === id ? 0 : b.created) - (a.id === id ? 0 : a.created));
        save();
      }
      fs.writeFileSync(index + '.tmp', JSON.stringify(next));
      fs.renameSync(index + '.tmp', index);
      info = {
        message: 'Bijgewerkt',
        at: Date.now(),
        files: Object.keys(cloud.files).length,
        chats: Object.keys(cloud.chats).length,
        conflicts,
      };
    } catch (e) {
      info = { ...info, message: e.code ? 'Controleer bestanden en lokale toegang.' : e.message };
    } finally {
      busy = false;
    }
    return state();
  }
  async function action(op, value) {
    if (op === 'deviceStatus') return state();
    if (op === 'deviceCode') return key;
    if (busy) throw Error('Synchronisatie bezig.');
    if (op === 'devicePause') {
      vault.write('device', '');
      key = '';
      info = { message: 'Losgekoppeld' };
      return state();
    }
    if (op === 'devicePair' && !key && typeof value === 'string' && value) return run(value);
    if (op === 'deviceNow' && key) return run();
    throw Error('Controleer de koppeling.');
  }
  function start(ready = () => true) {
    if (key && ready()) run();
    setInterval(() => {
      if (key && !busy && ready()) run();
    }, 90000).unref();
  }
  return { start, state, action };
}
module.exports = { create, files };
