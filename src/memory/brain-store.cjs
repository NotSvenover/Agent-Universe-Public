const fs = require('node:fs'),
  path = require('node:path'),
  { randomUUID, createHash } = require('node:crypto');
const hash = (text) => createHash('sha256').update(text).digest('hex');
function decode(text) {
  const value = JSON.parse(text);
  if (![undefined, 1].includes(value.schema)) throw Error('Onbekende geheugenversie');
  const { schema, digest, ...data } = value;
  if (
    !data ||
    !Array.isArray(data.notes) ||
    !Array.isArray(data.disabled) ||
    !['flags', 'uses', 'reviews'].every(
      (k) => data[k] && typeof data[k] === 'object' && !Array.isArray(data[k]),
    ) ||
    !data.notes.every((n) => n && typeof n.key === 'string' && typeof n.text === 'string') ||
    !Object.values(data.uses).every((u) => Array.isArray(u?.keys))
  )
    throw Error('Ongeldig geheugen');
  if (value.schema === 1 && hash(JSON.stringify(data)) !== value.digest)
    throw Error('Beschadigd geheugen');
  return data;
}
function create(dir) {
  const file = path.join(dir, 'brain-memory.json'),
    folder = path.join(dir, 'backups'),
    lock = file + '.lock';
  const backups = () =>
    fs.existsSync(folder)
      ? fs
          .readdirSync(folder)
          .filter((n) => /^backup-\d+(?:-[a-f0-9-]+)?\.json$/.test(n))
          .sort()
          .reverse()
      : [];
  const current = () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
  let raw = current(),
    stamp = raw === null ? null : hash(raw);
  function load() {
    if (raw !== null)
      try {
        return decode(raw);
      } catch (e) {
        if (e.message === 'Onbekende geheugenversie') throw e;
      } finally {
        raw = null;
      }
    for (const name of backups()) {
      try {
        const item = path.join(folder, name);
        if (fs.lstatSync(item).isFile()) return decode(fs.readFileSync(item, 'utf8'));
      } catch {}
    }
    if (stamp !== null) throw Error('Onleesbaar geheugen');
    return { notes: [], flags: {}, reviews: {}, uses: {}, disabled: [] };
  }
  function commit(data) {
    const id = randomUUID(),
      tmp = file + '.' + id;
    const text = JSON.stringify({ ...data, schema: 1, digest: hash(JSON.stringify(data)) });
    decode(text);
    try {
      fs.writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 });
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const pid = Number(fs.readFileSync(lock, 'utf8'));
      if (!Number.isSafeInteger(pid) || pid <= 0) throw Error('Onbekend schrijfslot');
      try {
        process.kill(pid, 0);
        throw Error('Geheugen is in gebruik');
      } catch (err) {
        if (err.code !== 'ESRCH') throw err;
      }
      fs.unlinkSync(lock);
      fs.writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 });
    }
    try {
      const before = current();
      if ((before === null ? null : hash(before)) !== stamp)
        throw Error('Geheugen elders gewijzigd. Herlaad eerst.');
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(tmp, text, { flag: 'wx', mode: 0o600, flush: true });
      fs.renameSync(tmp, file);
      stamp = hash(text);
      try {
        fs.writeFileSync(path.join(folder, 'backup-' + Date.now() + '-' + id + '.json'), text, {
          flag: 'wx',
          mode: 0o600,
          flush: true,
        });
        for (const name of backups()
          .filter((n) => /^backup-\d+-/.test(n))
          .slice(3))
          fs.unlinkSync(path.join(folder, name));
      } catch {
        console.warn('Geheugen opgeslagen, reservekopie niet bijgewerkt.');
      }
    } finally {
      fs.unlinkSync(lock);
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    }
  }
  return { load, commit };
}
// Keep one entry per key and invalidate only changed records on batch writes.
function index() {
  const entries = new Map(),
    cache = new Map();
  let source;
  function sync(data) {
    if (source === data) return;
    const seen = new Set();
    for (const f of data.facts) {
      seen.add(f.key);
      const prev = entries.get(f.key);
      if (!prev || prev.text !== f.text || prev.at !== f.at || prev.agent !== f.agent)
        entries.set(f.key, f);
    }
    for (const key of entries.keys()) if (!seen.has(key)) entries.delete(key);
    cache.clear();
    source = data;
  }
  function search(data, q, select) {
    sync(data);
    if (!cache.has(q)) {
      if (cache.size >= 64) cache.delete(cache.keys().next().value);
      cache.set(q, select([...entries.values()]));
    }
    return [...cache.get(q)];
  }
  return { sync, search, entries };
}
module.exports = { create, index, decode };
