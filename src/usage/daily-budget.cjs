// Account-wide percentage points. No chat data, token estimates or permanent exceptions.
const fs = require('node:fs'),
  path = require('node:path');
const limit = 14,
  weekMinutes = 7 * 24 * 60;
// Count calendar dates, independently of short and long daylight-saving days.
const dayIndex = (timestamp) => Date.parse(bounds(timestamp).day + 'T00:00:00Z') / 86400000;
const round = (n) => Math.round(n * 1000) / 1000;
function bounds(at) {
  const d = new Date(at);
  const day = [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
  const start = d.setHours(0, 0, 0, 0),
    reset = d.setDate(d.getDate() + 1);
  return { day, start, reset };
}
function valid(s) {
  return (
    (s?.v === 1 || (s?.v === 2 && Number.isFinite(s.carry) && s.carry >= 0)) &&
    Number.isSafeInteger(s.at) &&
    Number.isSafeInteger(s.weekEnd) &&
    s.weekEnd > s.at &&
    Number.isFinite(s.high) &&
    s.high >= 0 &&
    s.high <= 100 &&
    Number.isFinite(s.spent) &&
    s.spent >= 0 &&
    typeof s.day === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(s.day) &&
    Number.isSafeInteger(s.since) &&
    s.since <= s.at
  );
}
function carried(s) {
  if (!s) return 0;
  if (s.v === 2) return s.carry;
  // v1 stored today's spend but overwrote yesterday's reading at midnight.
  // We can recover it only if this week began yesterday and midnight is covered.
  const { start } = bounds(s.at);
  const weekStart = s.weekEnd - weekMinutes * 60000;
  if (s.since !== start || dayIndex(weekStart) !== dayIndex(start) - 1) return 0;
  return round(Math.max(0, s.high - s.spent - limit));
}
function advance(previous, window, at) {
  if (previous != null && (!valid(previous) || at < previous.at))
    throw Error('Controleer de lokale klok en de laatste dagmeting.');
  if (
    window?.minutes !== weekMinutes ||
    !Number.isFinite(window.left) ||
    window.left < 0 ||
    window.left > 100 ||
    !Number.isSafeInteger(window.reset) ||
    window.reset <= at
  )
    throw Error('Geen actuele Codex-weekmeting.');
  const { day, start } = bounds(at),
    used = round(100 - window.left);
  const rolling = previous?.day === day;
  // Small changes to the reset timestamp must not charge the same usage twice.
  const previousWeek =
    previous &&
    (at >= previous.weekEnd || window.reset - weekMinutes * 60000 >= previous.at) &&
    window.reset > previous.weekEnd + 60000 &&
    window.reset - weekMinutes * 60000 >= previous.at - 60000;
  const knownStart = window.reset - weekMinutes * 60000;
  const weekBeganToday = knownStart >= start && knownStart <= at + 60000;
  const nearMidnight = previous && previous.at >= start - 120000 && previous.at < start;
  let since = rolling ? previous.since : weekBeganToday || nearMidnight ? start : at;
  let high = used,
    spent = rolling ? previous.spent : 0;
  // Legacy readings could keep the previous week's high and debt after an
  // early account reset. On the first day the entire new week belongs to today.
  const mixed =
    rolling &&
    weekBeganToday &&
    previous.weekEnd === window.reset &&
    (carried(previous) > 0 ||
      previous.spent > previous.high ||
      (previous.high > previous.spent && used < previous.spent && previous.since === start));
  if (previousWeek || mixed) {
    return {
      v: 2,
      day,
      since: weekBeganToday ? start : at,
      at,
      weekEnd: window.reset,
      high: used,
      spent: used,
      carry: 0,
    };
  } else if (rolling || nearMidnight) {
    high = Math.max(used, previous.high);
    spent += high - previous.high;
  } else if (weekBeganToday) spent = used;
  const days = previous ? dayIndex(at) - dayIndex(previous.at) : 0;
  // Yesterday's excess reduces today's allowance. Unused allowance never accumulates.
  const carry =
    days > 0
      ? round(Math.max(0, carried(previous) + previous.spent - limit * days))
      : carried(previous);
  return { v: 2, day, since, at, weekEnd: window.reset, high, spent: round(spent), carry };
}
function describe(s) {
  const { start, reset } = bounds(s.at);
  const carry = carried(s),
    used = round(s.spent + carry);
  // A one-point buffer compensates for rounded or delayed account reports.
  return {
    day: s.day,
    used,
    spent: s.spent,
    carry,
    limit,
    left: round(Math.max(0, limit - used)),
    since: s.since,
    partial: s.since > start,
    reset,
    hold: used >= limit - 1,
    hard: used >= limit,
    margin: 1,
  };
}
function create(dir) {
  const file = path.join(dir, 'codex-day.json');
  let state;
  function load() {
    if (!state) {
      try {
        state = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (!valid(state)) throw Error('Ongeldige dagmeting');
      } catch (e) {
        state = null;
        if (e.code !== 'ENOENT') throw e;
      }
    }
  }
  async function readAccount(window, at, history) {
    load();
    const day = bounds(at);
    let seed;
    if (history && state?.day !== day.day && describe(advance(state, window, at)).partial) {
      const first = await history(window, at, day.start).catch(() => null);
      if (first) seed = advance(state, { ...window, left: 100 - first.used }, first.at);
    }
    return read(window, at, seed);
  }
  function read(window, at, seed) {
    load();
    const next = advance(seed || state, window, at);
    if (
      !state ||
      state.v !== next.v ||
      next.day !== state.day ||
      next.high !== state.high ||
      next.weekEnd !== state.weekEnd ||
      at - state.at >= 60000 ||
      next.spent !== state.spent ||
      next.carry !== state.carry ||
      bounds(at).reset - at <= 120000
    ) {
      fs.writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 });
      fs.renameSync(file + '.tmp', file);
      state = next;
    }
    return describe(next);
  }
  return { read, readAccount };
}
function combine(q, daily) {
  if (q.hold || !daily.hold) return { ...q, daily };
  const reason = daily.hard
    ? 'Dagbudget van 14 procentpunt bereikt.'
    : 'Laatste procentpunt van het dagbudget beschermd.';
  return {
    ...q,
    daily,
    hold: true,
    hard: daily.hard,
    dayOnly: true,
    reason: reason + ' Andere AI’s kunnen verder.',
  };
}
module.exports = { bounds, advance, describe, create, combine, limit, weekMinutes };
