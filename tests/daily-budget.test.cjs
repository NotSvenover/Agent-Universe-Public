const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const day = require('../src/usage/daily-budget.cjs'),
  usage = require('../src/usage/usage.cjs');
const at = new Date(2026, 11, 18, 19, 30).getTime(),
  week = 604800000,
  hr = 3600000;
const w = (n, reset = at - hr + week) => ({ minutes: 10080, left: 100 - n, reset });
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'budget-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test('Dagstart verdeelt resterend tegoed zonder dubbele aftrek, ook bij een herstart.', async (t) => {
  const dir = temp(t),
    first = day.bounds(at).reset;
  const yesterday = day.advance(null, w(22), first - 4000);
  const now = day.advance(yesterday, w(23), first + 60000);
  assert.equal(now.spent, 1);
  assert.equal(now.carry, 0);
  assert.equal(day.describe(now).limit, 11.14);
  const q = day.describe(now);
  assert.equal(q.used, 1);
  assert.equal(q.left, 10.14);
  assert.equal(q.hold, false);
  const legacy = { ...now, v: 1 };
  delete legacy.carry;
  const file = path.join(dir, 'codex-day.json');
  fs.writeFileSync(file, JSON.stringify(legacy));
  const restored = day.create(dir).read(w(23), first + 61000);
  assert.deepEqual(restored, q);
  assert.equal(JSON.parse(fs.readFileSync(file)).v, 2);
  const near = day.create(dir).read(w(33), first + 62000);
  assert.equal(near.used, 11);
  assert.ok(near.hold && !near.hard);
  const block = day.create(dir).read(w(34), first + 63000);
  assert.equal(block.used, 12);
  assert.ok(block.hard);
});
test('Eerdere weekstand en een gedeeltelijke eerste dag worden niet als schuld geboekt', () => {
  const first = day.bounds(at).reset;
  for (const since of [first, first + 1000]) {
    const old = {
      v: 1,
      since,
      day: day.bounds(first).day,
      weekEnd: first + hr,
      at: first + 60000,
      spent: 3,
      high: 80,
    };
    assert.equal(day.describe(day.advance(old, w(80, first + hr), first + 70000)).used, 3);
  }
  const partial = {
    v: 1,
    since: first + 1000,
    day: day.bounds(first).day,
    weekEnd: w(23).reset,
    at: first + 60000,
    spent: 1,
    high: 23,
  };
  assert.equal(day.describe(day.advance(partial, w(23), first + 70000)).used, 1);
});
test('Een latere start met een historisch meetpunt bewaart het openingssaldo en verrekent extra verbruik', async (t) => {
  const dir = temp(t),
    first = day.bounds(at).reset;
  const prev = day.create(dir);
  prev.read(w(22), at);
  const current = await day
    .create(dir)
    .readAccount(w(27), first + 4 * hr, async () => ({ at: first + hr, used: 22 }));
  assert.equal(current.carry, 0);
  assert.equal(current.opening, 78);
  assert.equal(current.used, 5);
  assert.equal(current.spent, 5);
  const end = day.bounds(first).reset;
  const late = day.create(dir).read(w(31), end - 2000);
  assert.equal(late.used, 9);
  const next = day.create(dir).read(w(31), end + 3000);
  assert.equal(next.carry, 0);
  assert.equal(next.left, 11.5);
  assert.equal(day.create(dir).read(w(31), day.bounds(end).reset + 500).carry, 0);
});
test('Geen opbouw van ongebruikt tegoed en geen dubbele aftrek bij klokverzet of overgeslagen dagen', () => {
  for (const stamp of [
    new Date(2026, 2, 29, 22),
    new Date(2026, 9, 25, 22),
    new Date(2026, 11, 18, 22),
  ]) {
    const next = day.bounds(+stamp).reset,
      reset = +stamp - 2 * hr + week;
    const over = day.advance(null, w(32, reset), +stamp);
    const current = day.advance(over, w(32, reset), next);
    assert.equal(current.carry, 0);
    assert.equal(day.describe(current).left, 9.71);
    assert.equal(day.advance(over, w(32, reset), day.bounds(next).reset).carry, 0);
    assert.equal(day.advance(day.advance(null, w(2, reset), +stamp), w(2, reset), next).carry, 0);
  }
});
test('Begin van de accountweek vandaag, afgeronde metingen, gedeeltelijke dag en marge', () => {
  let s = day.advance(null, w(7), at);
  assert.equal(day.describe(s).used, 7);
  assert.equal(day.describe(s).partial, false);
  assert.equal(day.describe(s).limit, 12.5);
  for (const n of [7, 6, 7, 9, 12]) s = day.advance(s, w(n), at + 100);
  assert.equal(s.spent, 12);
  const q = day.combine({ hold: false, hard: false }, day.describe(s));
  assert.ok(q.hold && q.dayOnly && !q.hard);
  const a = day.advance(s, w(14), at + 200);
  assert.ok(day.describe(a).hard);
  assert.equal(day.describe(day.advance(a, w(17), at + 400)).left, 0);
  const unknown = day.advance(null, w(74, at + hr), at);
  assert.ok(day.describe(unknown).partial);
  assert.equal(unknown.spent, 0);
});
test('Een reset van het weekvenster ververst het dagbudget', () => {
  let s = day.advance(null, w(80, at + hr), at);
  s = day.advance(s, w(89, at + hr + 1000), at + 1000);
  assert.equal(s.spent, 9);
  s = day.advance(s, w(2, at + hr + week + 1000), at + hr + 2000);
  assert.equal(s.spent, 2);
  s = day.advance(s, w(5, at + hr + week + 1000), at + hr + 3000);
  assert.equal(s.spent, 5);
  assert.throws(() => day.advance(s, w(1), at));
});
test('Lokale middernacht vernieuwt het budget, ook op een dag met klokverzet', () => {
  const end = day.bounds(at).reset;
  let s = day.advance(null, w(16), end - 20000);
  s = day.advance(s, w(17), end + 30000);
  assert.equal(s.spent, 1);
  assert.equal(s.day, '2026-12-19');
  assert.equal(day.describe(s).hold, false);
  for (const date of [new Date(2026, 2, 29, 11), new Date(2026, 9, 25, 11)]) {
    const next = new Date(day.bounds(+date).reset);
    assert.equal(next.getHours(), 0);
    assert.equal(next.getDate(), date.getDate() + 1);
  }
});
test('Herstart bewaart het tegoed, ongeldige gegevens of ontbrekende weekmeter blokkeren Codex', async (t) => {
  const dir = temp(t);
  day.create(dir).read(w(8), at);
  assert.equal(day.create(dir).read(w(14), at + 100).used, 14);
  fs.writeFileSync(path.join(dir, 'codex-day.json'), '{');
  const read = async () => ({
    rateLimits: {
      primary: {
        usedPercent: 4,
        windowDurationMins: 10080,
        resetsAt: Math.round(Date.now() / 1000) + 3600,
      },
    },
  });
  const meter = usage.create(dir, () => {}, read);
  for (let i = 0; i < 2; i++) assert.equal((await meter.check()).hard, true);
  const short = usage.create(
    temp(t),
    () => {},
    async () => {
      const p = await read();
      p.rateLimits.primary.windowDurationMins = 300;
      return p;
    },
  );
  assert.equal((await short.check()).hard, true);
});
test('Parallelle aanvragen delen één accountmeting. De gewone 5% reserve blijft leidend', async (t) => {
  let n = 0,
    used = 30;
  const meter = usage.create(
    temp(t),
    () => {},
    async () => {
      ++n;
      return {
        rateLimits: {
          primary: {
            usedPercent: used,
            windowDurationMins: 10080,
            resetsAt: Math.floor(Date.now() / 1000) + 5 * 86400,
          },
        },
      };
    },
  );
  await Promise.all(Array.from({ length: 15 }, () => meter.check()));
  assert.equal(n, 1);
  used += 14;
  const q = await meter.check();
  assert.ok(q.dayOnly && q.hard);
  used = 95;
  const blocked = await meter.check();
  assert.ok(!blocked.dayOnly && blocked.hard && blocked.hold);
});
test('Eenmalige toestemming geldt alleen voor de actuele opdracht en verliest van de reserve', async (t) => {
  let used = 30,
    calls = 0;
  const a = { id: 'a' },
    b = { id: 'b' };
  const meter = usage.create(
    temp(t),
    () => {},
    async () => ({
      rateLimits: {
        primary: {
          usedPercent: used,
          windowDurationMins: 10080,
          resetsAt: Math.floor(Date.now() / 1000) + 5 * 86400,
        },
      },
    }),
  );
  const start = await meter.check();
  assert.throws(() => meter.permit(a, start.daily.day));
  used = 44;
  const q = await meter.check();
  assert.throws(() => meter.permit(a, '2025-01-05'));
  meter.permit(a, q.daily.day);
  assert.equal(meter.get().hold, true);
  assert.equal(meter.get(a).allowedOnce, true);
  const ask = async () => {
    calls++;
    assert.ok(meter.active());
    return 'ok';
  };
  const res = await Promise.allSettled([
    meter.run(a, ask),
    meter.run(b, ask),
    meter.run({ id: 'a' }, ask),
  ]);
  assert.deepEqual(
    res.map((r) => r.status),
    ['fulfilled', 'rejected', 'rejected'],
  );
  assert.equal(calls, 1);
  meter.release(a);
  await assert.rejects(meter.run(a, ask));
  meter.permit(b, q.daily.day);
  used = 95;
  await meter.check();
  await assert.rejects(meter.run(b, ask));
  assert.equal(meter.get(b).hard, true);
  assert.equal(calls, 1);
});

test('Een latere start herkent eerder accountverbruik vandaag en negeert vreemde vensters en prompts', async (t) => {
  const root = temp(t),
    folder = path.join(root, 'sessions', '2026', '11', '25');
  fs.mkdirSync(folder, { recursive: true });
  const now = Date.now(),
    start = day.bounds(now).start,
    first = start + hr;
  const current = start + 8 * hr,
    weekly = w(45, start + 2 * 86400000);
  const row = (time, n, reset = weekly.reset, id = 'codex') =>
    JSON.stringify({
      timestamp: new Date(time).toISOString(),
      payload: {
        type: 'token_count',
        rate_limits: {
          limit_id: id,
          secondary: { window_minutes: 10080, used_percent: n, resets_at: reset / 1000 },
        },
      },
    });
  const write = (file, lines) => {
    const name = path.join(folder, file + '.jsonl');
    fs.writeFileSync(name, lines.join('\n'));
    fs.utimesSync(name, current / 1000, current / 1000);
  };
  write('z', [
    row(start - 1, 5),
    row(first - 90, 6, weekly.reset, 'other'),
    row(first - 80, 8, weekly.reset + 61000),
    'onleesbaar',
    '{"payload":{"type":"user_message","text":"privébericht"}}',
    row(first, 31, weekly.reset + 2000),
    row(first + hr, 40),
  ]);
  write('a', [row(first + 800, 32)]);
  const ledger = day.create(root);
  let calls = 0;
  const history = (...args) => {
    calls++;
    return require('../src/usage/account-baseline.cjs').firstToday(...args, root);
  };
  const q = await ledger.readAccount(weekly, current, history);
  assert.equal(q.used, 14);
  assert.equal(q.since, first);
  assert.ok(q.partial && !q.hard);
  assert.equal(q.opening, 69);
  const next = await day.create(root).readAccount({ ...weekly, left: 54 }, current + 5000, history);
  assert.equal(next.used, 15);
  assert.equal(calls, 1);
  assert.ok(!fs.readFileSync(path.join(root, 'codex-day.json'), 'utf8').includes('privébericht'));
});

test('Vroege weekreset herstelt een gemengde meting en bewaart nieuw verbruik', (t) => {
  const dir = temp(t),
    file = path.join(dir, 'codex-day.json');
  const old = { ...day.advance(null, w(58), at), spent: 36, carry: 8 };
  fs.writeFileSync(file, JSON.stringify(old));
  const now = day.create(dir).read(w(1), at + 1000);
  assert.deepEqual([now.used, now.carry, now.left], [1, 0, 11.5]);
  assert.equal(day.create(dir).read(w(2), at + 2000).used, 2);
  assert.equal(day.create(dir).read(w(1), at + 3000).used, 2);
  const prev = { ...old, weekEnd: at + 2 * hr };
  assert.equal(day.describe(day.advance(prev, w(1), at + 3000)).used, 36);
});

test('Een vervroegd nieuw weekvenster telt meteen vanaf de nieuwe meting', () => {
  const old = day.advance(null, w(58, at + 3 * hr), at - 2 * hr);
  assert.equal(day.describe(day.advance(old, w(1), at)).used, 1);
});

test('70 over drie kalenderdagen blijft vandaag 23,33 en wordt morgen opnieuw verdeeld', () => {
  const end = day.bounds(at).reset,
    reset = end + 30 * hr;
  let s = day.advance(null, w(30, reset), at);
  assert.equal(day.describe(s).limit, 23.33);
  s = day.advance(s, w(40, reset), end - 500);
  assert.equal(day.describe(s).limit, 23.33);
  const next = day.describe(day.advance(s, w(41, reset), end + 300));
  assert.deepEqual([next.limit, next.used, next.left], [30, 1, 29]);
  assert.equal(day.describe(day.advance(null, w(30, end), at)).limit, 70);
});

test('Zaterdagavond tot zaterdagavond raakt acht dagen. Zondag resteren zeven.', () => {
  const start = +new Date(2026, 11, 19, 22, 49, 38);
  const reset = start + week,
    midnight = day.bounds(start).reset;
  const saturday = day.advance(null, w(0, reset), start);
  assert.deepEqual([day.describe(saturday).days, day.describe(saturday).limit], [8, 12.5]);
  const late = day.advance(saturday, w(3, reset), midnight - 100);
  const sunday = day.describe(day.advance(late, w(4, reset), midnight + 100));
  assert.deepEqual([sunday.days, sunday.opening, sunday.limit, sunday.left], [7, 97, 13.86, 12.86]);
  const last = day.advance(late, w(90, reset), reset - 500);
  assert.equal(day.describe(last).days, 1);
  const renewed = day.describe(day.advance(last, w(0, reset + week), reset));
  assert.deepEqual([renewed.days, renewed.limit, renewed.used], [8, 12.5, 0]);
});
test('Vooraf extra ruimte voor uitsluitend deze zelfupdate, nooit voorbij de accountreserve', async (t) => {
  let used = 30;
  const meter = usage.create(
    temp(t),
    () => {},
    async () => ({
      rateLimits: {
        primary: {
          usedPercent: used,
          windowDurationMins: 10080,
          resetsAt: Math.floor(Date.now() / 1000) + 5 * 86400,
        },
      },
    }),
  );
  const job = { selfEdit: true, council: {} };
  const q = await meter.check();
  assert.throws(() => meter.permit({}, q.daily.day, true));
  meter.permit(job, q.daily.day, true);
  used = 49;
  await meter.check();
  assert.equal(meter.get(job).allowedOnce, true);
  assert.equal(meter.get({ ...job }).hold, true);
  used = 99;
  await meter.check();
  assert.equal(meter.get(job).hold, true);
});
