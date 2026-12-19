// A round can run in a separate local profile while an older server is still open.
// The primary app reads committed snapshots on demand. Only the owner runs the round.
const fs = require('node:fs'),
  path = require('node:path');
const learning = require('./learning.cjs'),
  session = require('./learning-session.cjs');
const manifest = 'learning-transfer.json';
const db = 'learning.json',
  usage = 'agent-usage.json',
  progress = 'learning-session.json';
const read = (dir, file) => fs.readFileSync(path.join(dir, file));
function folder(dir, name) {
  if (typeof name !== 'string' || !/^learning-[a-z0-9-]{1,70}$/.test(name))
    throw Error('Ongeldige rondemap');
  const child = path.join(dir, name);
  if (!fs.lstatSync(child).isDirectory()) throw Error('Ongeldige rondemap');
  return child;
}
function write(dir, name, bytes) {
  const dst = path.join(dir, name),
    tmp = dst + '.incoming-' + require('node:crypto').randomUUID();
  fs.writeFileSync(tmp, bytes, { mode: 0o600, flag: 'wx' });
  try {
    fs.renameSync(tmp, dst);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
function prepare(dir, name, id) {
  const child = folder(dir, name);
  if (session.create(child, Date.now).read()?.id !== id || !id) throw Error('Andere ronde');
  for (const file of [db, usage]) {
    if (!read(dir, file).equals(read(child, file + '.initial')))
      throw Error('Lokale bestanden gewijzigd');
  }
  if (fs.existsSync(path.join(dir, progress))) throw Error('Er is al een lokaal herstelpunt');
  fs.writeFileSync(path.join(dir, manifest), JSON.stringify({ name, id }), {
    mode: 0o600,
    flag: 'wx',
  });
}
function source(dir) {
  const marker = path.join(dir, manifest);
  const { name, id } = JSON.parse(read(dir, manifest));
  const child = folder(dir, name);
  const round = session.create(child, Date.now).read();
  if (!round || round.id !== id || !round.withoutCodex || round.attempts?.codex)
    throw Error('Controleer de bronronde');
  return { child, round };
}
function snapshot(dir, child, round) {
  const original = read(child, db + '.initial'),
    result = read(child, db);
  const existing = read(dir, db);
  const old = JSON.parse(original),
    bank = learning.create(child),
    rows = bank.rows(),
    keys = new Set(rows.map((x) => x.key));
  const before = [...old.facts, ...(old.design || [])];
  if (
    bank.state().invalid ||
    keys.size !== rows.length ||
    keys.size !== before.length + round.added ||
    before.some((x) => !keys.has(x.key))
  )
    throw Error('Onvolledige kennisbank');
  // A save writes the database first and publishes its checkpoint second.
  if (
    !result.equals(read(child, db)) ||
    (!existing.equals(original) && !existing.equals(result)) ||
    (fs.existsSync(path.join(dir, progress)) && !read(dir, progress).equals(read(child, progress)))
  )
    throw Error('Andere lokale leerronde');
  return { original, result, bank };
}
function restore(dir) {
  const marker = path.join(dir, manifest);
  if (!fs.existsSync(marker)) return;
  const { child, round } = source(dir);
  if (round.reason === 'active') return 'active';
  if (!['timeout', 'finished'].includes(round.reason)) throw Error('Ronde niet afgerond');
  const { original, result } = snapshot(dir, child, round);
  const metrics = read(child, usage),
    current = read(dir, usage);
  const incoming = JSON.parse(metrics);
  if (!incoming?.rows || typeof incoming.rows !== 'object' || Array.isArray(incoming.rows))
    throw Error('Ongeldige tellers');
  const transferUsage = current.equals(read(child, usage + '.initial'));
  write(dir, db + '.previous', original);
  write(dir, db, result);
  write(dir, progress, read(child, progress));
  if (transferUsage) write(dir, usage, metrics);
  fs.unlinkSync(marker);
  return transferUsage || current.equals(metrics) ? 'imported' : 'kept-local-usage';
}
function create(dir, options = {}) {
  let own = learning.create(dir, options),
    external,
    version = '',
    problem = '';
  const marker = path.join(dir, manifest);
  function changed() {
    options.changed?.();
  }
  function sync() {
    if (own.busy()) return;
    if (!fs.existsSync(marker)) {
      if (external || problem) {
        external = null;
        version = problem = '';
        changed();
      }
      return;
    }
    try {
      const { child, round } = source(dir);
      if (round.reason === 'active') {
        const file = fs.statSync(path.join(child, db), { bigint: true });
        const stamp = [round.id, round.checked, round.reviews, file.mtimeNs, file.size].join(':');
        if (stamp === version && !problem) return;
        const { bank } = snapshot(dir, child, round);
        const current = source(dir).round;
        if (
          current.id !== round.id ||
          current.reason !== 'active' ||
          current.checked !== round.checked
        )
          return;
        external = { bank, round };
        version = stamp;
        problem = '';
        changed();
        return;
      }
      if (round.reason === 'stopped' || round.reason === 'error' || round.reason === 'undone') {
        // Keep an incomplete profile separate and never apply a cancelled snapshot.
        if (external || problem) {
          external = null;
          version = problem = '';
          changed();
        }
        return;
      }
      const result = restore(dir);
      if (!result || result === 'active') return;
      own = learning.create(dir, options);
      own.resume();
      external = null;
      problem = version = '';
      if (result === 'imported') options.reloadUsage?.();
      changed();
    } catch {
      // A concurrent write may briefly expose only half a checkpoint. Retain the last
      // coherent view until the next ordinary request. Never write into the other profile.
      if (!problem) {
        problem = 'Nieuwe kennis nog niet beschikbaar. De opgeslagen versies blijven behouden.';
        changed();
      }
    }
  }
  function state() {
    if (!external) return { ...own.state(), transferWarning: problem };
    const { bank, round } = external;
    const recent = bank
      .rows()
      .filter((a) => a.at >= round.start)
      .sort((a, b) => b.at - a.at)
      .slice(0, 3);
    return {
      ...bank.state(),
      ...round,
      external: true,
      running: true,
      undo: false,
      transferWarning: problem,
      phase: 'Live kennis uit aparte ronde',
      events: recent.map(
        (r) => r.model + ' · ' + (r.title || r.page?.title || r.text.split(' — ')[0]),
      ),
    };
  }
  function action(input) {
    sync();
    if (input.key === 'status') return state();
    if (external || problem)
      throw Error('Beheer de lopende ronde in het venster waarin die is gestart.');
    return own.action(input);
  }
  return {
    sync,
    state,
    action,
    resume: () => own.resume(),
    busy: () => !!external || own.busy(),
    rows: () => (external?.bank || own).rows(),
    match: (q) => (external?.bank || own).match(q),
    image: (key, n) => own.image(key, n),
  };
}
module.exports = { prepare, restore, create };
