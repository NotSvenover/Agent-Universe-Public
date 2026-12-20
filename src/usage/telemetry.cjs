const fs = require('fs'),
  p = require('path');
const google = require('../ai/google-models.cjs');
const family = (m) => (m.startsWith('gpt-') ? 'Codex' : m);
function month() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
module.exports = function (dir, files, ready, connected = () => false) {
  const path = p.join(dir, 'agent-usage.json');
  const db = fs.existsSync(path)
    ? JSON.parse(fs.readFileSync(path))
    : { start: Date.now(), rows: {} };
  if (
    !db.months &&
    new Date(db.start).toDateString() !== 'Invalid Date' &&
    new Date(db.start).getMonth() === new Date().getMonth() &&
    new Date(db.start).getFullYear() === new Date().getFullYear()
  ) {
    const rows = structuredClone(db.rows);
    if (rows.Codex) {
      rows['Codex (eerder)'] = rows.Codex;
      delete rows.Codex;
    }
    db.months = { [month()]: { start: db.start, rows } };
  }
  const active = new Set(),
    recent = [];
  const save = () => {
    fs.writeFileSync(path + '.tmp', JSON.stringify(db));
    fs.renameSync(path + '.tmp', path);
  };
  const period = () => ((db.months ??= {})[month()] ??= { start: Date.now(), rows: {} });
  const row = (data, m) => (data.rows[m] ??= { calls: 0, errors: 0 });
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles' });
  function windowFor(model, now) {
    const date = day.format(now),
      store = (db.geminiMeter ??= {});

    const bucket = (store[model] ??= { date, count: 0, requests: [] });
    // Midnight Pacific resets RPD only. The rolling minute and cooldown can span midnight.
    if (bucket.date !== date) {
      bucket.date = date;
      bucket.count = 0;
    }
    bucket.requests = bucket.requests.filter((x) => x.time > now - 60000);
    return bucket;
  }
  function beginGemini(model, estimatedInput = 0) {
    if (!Number.isSafeInteger(estimatedInput) || estimatedInput < 0)
      throw RangeError('Ongeldige tokenschatting');
    const time = Date.now();
    const entry = geminiUsage(time).find((x) => x.model === model);
    if (!entry || entry.reason)
      throw Error('Google HTTP 429 · ' + (entry?.reason || 'Onbekend model'));
    if (estimatedInput > entry.remainingTpm) throw Error('Google HTTP 429 · Minuutlimiet (TPM)');
    const bucket = windowFor(model, time),
      req = { time, input: estimatedInput };
    bucket.count++;
    bucket.requests.push(req);
    save();
    return (n) => {
      if (Number.isSafeInteger(n) && n >= 0) {
        req.input = n;
        save();
      }
    };
  }
  function success(model) {
    const b = windowFor(model, Date.now());
    b.success = Date.now();
    delete b.error;
    delete b.until;
    delete b.failures;
  }
  function cooldown(model, status, retry) {
    if (![408, 429, 503, 404, 403, 401].includes(status)) return;
    const b = windowFor(model, Date.now());
    b.failures = (b.failures || 0) + 1;
    const wait =
      Number(retry) > 0
        ? Number(retry)
        : status === 429
          ? 60
          : status === 404
            ? 3600
            : Math.min(1800, 180 * 2 ** Math.min(b.failures - 1, 4));
    b.until = Date.now() + 1000 * Math.min(3600, Math.max(1, wait));
    b.error = status;
    save();
  }
  function geminiUsage(now = Date.now()) {
    return google.profiles.map(({ model, maxRpm, maxTpm, maxRpd }) => {
      const b = windowFor(model, now);
      const row = {
        model,
        maxRpm,
        maxTpm,
        maxRpd,
        rpm: b.requests.length,
        tpm: b.requests.reduce((v, r) => v + r.input, 0),
        rpd: b.count,
      };
      row.remainingTpm = Math.max(0, maxTpm - row.tpm);
      row.until = b.until;
      row.success = b.success;
      row.reason =
        google.reason(row) ||
        (b.until > now
          ? b.error === 408
            ? 'Tijd verstreken'
            : b.error === 503
              ? 'Druk bij Google'
              : 'HTTP ' + b.error
          : '');
      return row;
    });
  }
  function tokens(model, n) {
    if (!Number.isSafeInteger(n) || n <= 0) return;
    for (const r of [row(db, family(model)), row(period(), model)]) {
      r.tokens = (r.tokens || 0) + n;
      r.measured = (r.measured || 0) + 1;
    }
    save();
  }
  async function record(model, fn, info = {}) {
    const ev = { model, start: Date.now(), ...info },
      rows = [row(db, family(model)), row(period(), model)];
    rows.forEach((r) => r.calls++);
    active.add(ev);
    save();
    try {
      return await fn();
    } catch (err) {
      rows.forEach((r) => r.errors++);
      ev.error = true;
      throw err;
    } finally {
      active.delete(ev);
      recent.unshift({ ...ev, end: Date.now() });
      recent.splice(50);
      save();
    }
  }
  function report() {
    const m = period();
    const status = (name) =>
      files[name]
        ? ready(name)
          ? 'Lokaal · onbeperkt'
          : 'Niet geladen'
        : family(name) === 'Codex'
          ? 'Gedeeld Codex-quotum'
          : google.variants.has(name) && !connected()
            ? 'API-sleutel ontbreekt'
            : 'Limiet onbekend';
    const list = (d, names) =>
      [...new Set([...names, ...Object.keys(d.rows)])].map((name) => ({
        name,
        ...(d.rows[name] || { calls: 0, errors: 0 }),
        status: status(name),
      }));
    const names = ['GitHub Copilot', 'Gemini', ...Object.keys(files)];
    const rows = list(db, ['Codex', ...names]);
    return {
      geminiUsage: geminiUsage(),
      start: db.start,
      rows,
      tokens: rows.reduce((n, r) => n + (r.tokens || 0), 0),
      measured: rows.reduce((n, r) => n + (r.measured || 0), 0),
      total: rows.reduce((n, r) => n + r.calls, 0),
      month: month(),
      since: m.start,
      monthly: list(m, names),
      active: [...active],
      recent,
    };
  }
  function applied(model, name) {
    recent.unshift({ model, role: 'Opgeslagen', task: name, start: Date.now(), end: Date.now() });
    recent.splice(50);
  }
  function reload() {
    if (active.size) return;
    const updated = JSON.parse(fs.readFileSync(path));
    if (updated?.rows && updated.start === db.start) Object.assign(db, updated);
  }
  return { beginGemini, geminiUsage, cooldown, success, tokens, record, report, applied, reload };
};
