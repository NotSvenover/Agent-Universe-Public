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
    folder = path.join(dir, 'backups');
  const backups = () =>
    fs.existsSync(folder)
      ? fs
          .readdirSync(folder)
          .filter((n) => /^backup-\d+(?:-[a-f0-9-]+)?\.json$/.test(n))
          .sort()
          .reverse()
      : [];
  const current = () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
  const persist = writer(file);
  function load() {
    const raw = current();
    if (raw !== null)
      try {
        return decode(raw);
      } catch (e) {
        if (e.message === 'Onbekende geheugenversie') throw e;
      }
    for (const name of backups()) {
      try {
        const item = path.join(folder, name);
        if (fs.lstatSync(item).isFile()) return decode(fs.readFileSync(item, 'utf8'));
      } catch {}
    }
    if (raw !== null) throw Error('Onleesbaar geheugen');
    return { notes: [], flags: {}, reviews: {}, uses: {}, disabled: [] };
  }
  function commit(data) {
    const id = randomUUID();
    const text = JSON.stringify({ ...data, schema: 1, digest: hash(JSON.stringify(data)) });
    decode(text);
    fs.mkdirSync(folder, { recursive: true });
    persist(text, data.notes, () => {
      try {
        fs.writeFileSync(path.join(folder, 'backup-' + Date.now() + '-' + id + '.json'), text, {
          flag: 'wx',
          mode: 0o600,
          flush: !process.permission,
        });
        for (const name of backups()
          .filter((n) => /^backup-\d+-/.test(n))
          .slice(3))
          fs.unlinkSync(path.join(folder, name));
      } catch {
        console.warn('Geheugen opgeslagen, reservekopie niet bijgewerkt.');
      }
    });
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
function writer(file) {
  const current = () => (fs.existsSync(file) ? hash(fs.readFileSync(file)) : null);
  let stamp = current();
  return function persist(text, records, backup) {
    const db = new (require('node:sqlite').DatabaseSync)(file + '.index.sqlite');
    const tmp = file + '.' + randomUUID();
    try {
      db.exec(
        'PRAGMA busy_timeout=350; BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,digest TEXT NOT NULL)',
      );
      if (current() !== stamp) throw Error('Geheugen elders gewijzigd. Herlaad eerst.');
      const prev = new Map(
        db
          .prepare('SELECT id,digest FROM records')
          .all()
          .map((r) => [r.id, r.digest]),
      );
      const put = db.prepare('INSERT OR REPLACE INTO records VALUES (?,?)');
      const remove = db.prepare('DELETE FROM records WHERE id=?');
      for (const item of records) {
        const code = hash(JSON.stringify(item));
        if (prev.get(item.key) !== code) put.run(item.key, code);
        prev.delete(item.key);
      }
      for (const key of prev.keys()) remove.run(key);
      fs.writeFileSync(tmp, text, { flag: 'wx', mode: 0o600, flush: !process.permission });
      fs.renameSync(tmp, file);
      stamp = hash(text);
      // JSON remains authoritative. The derived index is reconciled on the next write after a crash.
      backup?.();
      try {
        db.exec('COMMIT');
      } catch {
        // A failed cache commit must not invalidate a durable JSON transaction.
        console.warn('Index wordt opnieuw opgebouwd bij de volgende wijziging.');
      }
    } finally {
      db.close();
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    }
  };
}
module.exports = { writer, create, index, decode };
