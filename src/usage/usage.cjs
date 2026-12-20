const fs = require('fs'),
  p = require('path'),
  cp = require('child_process'),
  readline = require('readline');
function account() {
  return new Promise((resolve, reject) => {
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !k.startsWith('CODEX_')),
    );
    const cli = require('../core/desktop.cjs').runtime();
    if (!cli) return resolve(null);
    const c = cp.spawn(cli.file, [...cli.args, 'app-server'], { env, windowsHide: true });
    const send = (method, id, params) =>
      c.stdin.write(JSON.stringify({ method, id, params }) + '\n');
    let done = false;
    const timer = setTimeout(() => finish(null), 10000);
    function finish(data) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      c.stdin.end();
      if (!data && c.pid && c.exitCode === null)
        cp.spawn('taskkill.exe', ['/pid', String(c.pid), '/t', '/f'], {
          windowsHide: true,
          stdio: 'ignore',
        }).on('error', () => {});
      data ? resolve(data) : reject(Error('Geen actuele Codex-meting'));
    }
    c.stderr.resume();
    c.on('error', () => finish(null));
    c.on('close', () => finish(null));
    c.stdin.on('error', () => finish(null));
    readline.createInterface({ input: c.stdout }).on('line', (line) => {
      try {
        const m = JSON.parse(line);
        if (m.id === 1) {
          send('initialized');
          send('account/rateLimits/read', 2);
        }
        if (m.id === 2) finish(m.result);
      } catch {}
    });
    send('initialize', 1, { clientInfo: { name: 'universe', version: '3.0' } });
  });
}
function parse(result, reserve) {
  const limits = result?.rateLimitsByLimitId?.codex || result?.rateLimits;
  // The account may expose just one window. A supplied but invalid one is a failed reading.
  const windows = [limits?.primary, limits?.secondary]
    .filter((w) => w != null)
    .map((item) => {
      if (
        !item ||
        !Number.isFinite(item.usedPercent) ||
        item.usedPercent < 0 ||
        item.usedPercent > 100 ||
        !Number.isFinite(item.windowDurationMins) ||
        item.windowDurationMins <= 0 ||
        !Number.isFinite(item.resetsAt) ||
        item.resetsAt * 1000 <= Date.now()
      )
        throw Error('Onvolledige meting');
      return {
        minutes: item.windowDurationMins,
        left: 100 - item.usedPercent,
        reset: item.resetsAt * 1000,
      };
    });
  if (!windows.length) throw Error('Geen meetvenster');
  const remaining = Math.min(...windows.map((w) => w.left));
  const blocked =
    result.ordinaryUsageAllowed === false ||
    limits.spendControlReached ||
    limits.rateLimitReachedType;
  const hard = !!blocked || remaining <= reserve;
  const hold = hard || remaining <= reserve + 5;
  return {
    windows,
    reserve,
    remaining,
    hard,
    hold,
    at: Date.now(),
    reason: blocked
      ? 'Codex meldt een limiet.'
      : hold
        ? 'Reserve beschermd · nog ' + remaining + '% in het krapste venster.'
        : '',
  };
}
const day = require('./daily-budget.cjs');
function create(dir, notify, read = account) {
  const ledger = day.create(dir),
    exceptions = new WeakMap();
  const history =
    read === account && !process.env.UNIVERSE_DATA
      ? require('./account-baseline.cjs').firstToday
      : null;
  let active = 0;
  function view(q, j) {
    if (
      !j ||
      !q.dayOnly ||
      !q.daily ||
      q.daily.reset <= Date.now() ||
      exceptions.get(j) !== q.daily.day
    )
      return q;
    return { ...q, hold: false, hard: false, dayOnly: false, allowedOnce: true, reason: '' };
  }
  function permit(j, date, approveUpdate = false) {
    if (!date) return;
    const q = get();
    const advance =
      approveUpdate === true && j?.selfEdit && j?.council && !j.withoutCodex && !q.hold;
    if (!j || (!q.dayOnly && !advance) || !q.daily || q.daily.day !== date)
      throw Error('Het Codex-budget is veranderd. Controleer het dagbudget opnieuw.');
    exceptions.set(j, date);
  }
  async function run(j, execute) {
    const q = await check(1500, j);
    if (q.hold) throw Error('Stap nog niet gestart. ' + q.reason);
    active++;
    try {
      return await execute();
    } finally {
      active--;
      if (!active) check().catch(() => {});
    }
  }
  const file = p.join(dir, 'reserve.json');
  let reserve = 5,
    flight,
    last;
  try {
    const n = JSON.parse(fs.readFileSync(file));
    if ([5, 10, 15, 20, 25, 30, 40].includes(n)) reserve = n;
  } catch {}
  const unknown = () => ({
    reserve,
    at: Date.now(),
    windows: [],
    hold: true,
    hard: true,
    reason: 'Geen actuele Codex-meting. Uit voorzorg gepauzeerd.',
  });
  function get(j) {
    if (
      !last ||
      Date.now() >= last.daily?.reset ||
      Date.now() - last.at > 90000 ||
      last.windows.some((w) => w.reset <= Date.now())
    )
      return unknown();
    return view(last, j);
  }
  function check(age = 0, j) {
    if (flight) return flight.then((q) => view(q, j));
    if (
      last &&
      Date.now() < last.daily?.reset &&
      Date.now() - last.at < age &&
      last.reserve === reserve &&
      last.windows.every((w) => w.reset > Date.now())
    )
      return Promise.resolve(view(last, j));
    flight = Promise.resolve()
      .then(read)
      .then((d) => parse(d, reserve))
      .then(async (q) => {
        const week = q.windows.find((w) => w.minutes === day.weekMinutes);
        if (!week)
          return {
            ...q,
            hold: true,
            hard: true,
            reason: 'Weekmeting ontbreekt. Andere AI’s kunnen verder.',
          };
        try {
          return day.combine(q, await ledger.readAccount(week, q.at, history));
        } catch {
          return {
            ...q,
            hold: true,
            hard: true,
            reason: 'Dagmeting niet beschikbaar. Controleer de pc-klok en de lokale opslag.',
          };
        }
      })
      .catch(unknown)
      .then((v) => {
        last = v;
        notify(v);
        return v;
      })
      .finally(() => (flight = null));
    return flight.then((q) => view(q, j));
  }
  function set(n) {
    if (![5, 10, 15, 20, 25, 30, 40].includes(n)) throw Error('Ongeldige reserve');
    fs.writeFileSync(file, JSON.stringify(n));
    reserve = n;
    return check();
  }
  return {
    get,
    check,
    set,
    run,
    permit,
    view,
    release: (j) => exceptions.delete(j),
    active: () => active,
  };
}
module.exports = { create, parse, account };
