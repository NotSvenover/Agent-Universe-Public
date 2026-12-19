// Used by both the browser and the server. Learns durations from existing jobs.
// No prompts, answers, or additional history files are needed for prediction.
(function (scope) {
  const minute = 60000;
  function begin(job, now = Date.now()) {
    const clock = (job.clock ??= { active: 0 });
    if (!clock.since) clock.since = now;
  }
  function finish(job, now = Date.now()) {
    const clock = job.clock;
    if (clock?.since) {
      clock.active += Math.max(0, now - clock.since);
      delete clock.since;
    }
  }
  function elapsed(job, now) {
    if (job.clock)
      return (
        job.clock.active +
        (job.clock.since && job.state === 'Bezig' ? Math.max(0, now - job.clock.since) : 0)
      );
    const starts = job.team.map((a) => a.start).filter(Number.isFinite);
    if (job.state === 'Wacht op jou' || (!starts.length && job.state !== 'Bezig')) return 0;
    const start = job.council && starts.length ? Math.min(...starts) : job.created;
    const end =
      job.state === 'Bezig' ? now : Math.max(start, ...job.team.map((t) => t.end || t.start || 0));
    return Math.max(0, end - start);
  }
  function kind(j, a) {
    if (j.council) return a.stage === 1 ? 'advice' : j.edit ? 'edit' : 'answer';
    if (j.parallel || j.coordinated) {
      if (a.stage === 0) return 'plan';
      if (/review|test/i.test(a.name)) return 'test';
      if (a === j.team.at(-1)) return 'report';
      return 'module';
    }
    if (j.edit && a.name === 'Developer') return 'edit';
    if (j.team.length === 1) return 'answer';
    return 'role:' + a.name;
  }
  function lane(model) {
    if (/^gpt-/.test(model)) return 'codex';
    if (/^(Qwen|DeepSeek|Mistral|Ollama ·|Gemma 3 )/.test(model)) return 'local';
    return 'cloud';
  }
  function size(j) {
    const n = String(j.task || '').length + (j.files?.length || 0) * 300;
    return (n < 220 ? 0 : n < 1200 ? 1 : 2) + (j.media?.length ? 2 : 0);
  }
  function initial(j, a) {
    const role = kind(j, a),
      m = a.model,
      group = lane(m);
    const multiplier = 1 + Math.min(3, size(j)) * (role === 'edit' ? 0.28 : 0.12);
    const brief =
      group === 'local'
        ? /DeepSeek/.test(m)
          ? [18, 58]
          : /7B/.test(m)
            ? [10, 40]
            : [7, 30]
        : group === 'codex'
          ? [5, 25]
          : /Copilot/.test(m)
            ? [4, 20]
            : [1.4, 12];
    const answer = group === 'local' ? [9, 55] : group === 'codex' ? [6, 35] : [2, 25];
    const edit = group === 'codex' ? [40, 290] : group === 'local' ? [16, 100] : [5, 55];
    const pair =
      {
        advice: brief,
        answer,
        edit,
        report: [12, 80],
        plan: [15, 105],
        module: [70, 480],
        test: [25, 270],
      }[role] || answer;
    return pair.map((n) => n * 1000 * multiplier);
  }
  function quantile(array, p) {
    const k = (array.length - 1) * p,
      i = Math.floor(k);
    return array[i] + (array[Math.ceil(k)] - array[i]) * (k - i);
  }
  const bank = new WeakMap();
  function list(jobs) {
    if (bank.has(jobs)) return bank.get(jobs);
    const entries = [];
    for (const j of jobs) {
      if (j.state !== 'Klaar' || !j.team?.length) continue;
      const scale = size(j);
      for (const a of j.team) {
        const ms = a.end - (a.attemptStart || a.start);
        if (
          a.state !== 'Klaar' ||
          a.interrupted ||
          !Number.isFinite(ms) ||
          ms < 250 ||
          ms > 3600000
        )
          continue;
        entries.push({
          job: j.id,
          model: a.model,
          lane: lane(a.model),
          kind: kind(j, a),
          scale,
          ms,
          at: a.end,
        });
      }
    }
    const history = entries.sort((a, b) => b.at - a.at).slice(0, 1500);
    bank.set(jobs, history);
    return history;
  }
  function predict(history, j, a) {
    const k = kind(j, a),
      group = lane(a.model),
      s = size(j);
    const base = initial(j, a),
      matches = history.filter(
        (x) => x.job !== j.id && x.kind === k && x.lane === group && Math.abs(x.scale - s) <= 1,
      );
    const same = matches.filter((x) => x.model === a.model);
    const selected = (same.length >= 3 ? same : matches).slice(0, 25);
    if (selected.length < 3) return { range: base, n: 0 };
    const times = selected.map((t) => t.ms).sort((a, b) => a - b);
    const mid = quantile(times, 0.5);
    // Clip isolated long tails. The range still widens when several runs were slow.
    const lo = Math.max(mid * 0.36, Math.min(mid * 0.83, quantile(times, 0.22)));
    const hi = Math.max(mid * 1.23, Math.min(mid * 2.35, quantile(times, 0.83)));
    const weight = same.length >= 3 ? Math.min(0.95, 0.55 + selected.length * 0.065) : 0.4;
    const range = [lo, hi].map((n, i) => n * weight + base[i] * (1 - weight));
    return { range, n: selected.length };
  }
  function liveScale(j) {
    const rates = new Map();
    if (!j.council) return rates;
    for (const a of j.team) {
      const ms = a.end - a.start;
      if (a.stage !== 1 || a.state !== 'Klaar' || a.interrupted || !Number.isFinite(ms) || ms < 250)
        continue;
      const key = lane(a.model),
        values = rates.get(key) || [];
      values.push(ms / (initial(j, a).reduce((x, y) => x + y) / 2));
      rates.set(key, values);
    }
    for (const [key, values] of rates) {
      if (values.length < 2) {
        rates.delete(key);
        continue;
      }
      rates.set(
        key,
        Math.max(
          0.35,
          Math.min(
            2,
            quantile(
              values.sort((a, b) => a - b),
              0.5,
            ),
          ),
        ),
      );
    }
    return rates;
  }
  function remaining(estimate, elapsed) {
    const [low, high] = estimate;
    if (!elapsed) return estimate;
    // Once overdue, show a rolling range, never a false countdown to zero.
    if (elapsed >= high) {
      const next = Math.max(3000, Math.min(120000, elapsed * 0.3));
      return [next * 0.25, next * 1.8];
    }
    return [
      Math.max(700, Math.min(low * 0.15, 2500), low - elapsed),
      Math.max(1800, high * 0.18, high - elapsed),
    ];
  }
  function schedule(items, width, k) {
    if (!items.length) return 0;
    const active = items.filter((i) => i.a.state === 'Bezig'),
      waiting = items.filter((i) => i.a.state === 'Wacht');
    const slots = Array.from(
      { length: Math.max(1, width, active.length) },
      (_, i) => active[i]?.range[k] || 0,
    );
    for (const item of waiting) {
      const index = slots.indexOf(Math.min(...slots));
      slots[index] += item.range[k];
    }
    return Math.max(...slots);
  }
  function makespan(j, items, k) {
    let total = 0;
    for (const stage of new Set(items.map((i) => i.a.stage))) {
      const batch = items.filter((i) => i.a.stage === stage);
      if (!j.council) {
        total += schedule(batch, j.limit || batch.length, k);
        continue;
      }
      const group = (key) => batch.filter((i) => lane(i.a.model) === key);
      const local = group('local').sort(
        (x, y) => Number(y.a.model === 'DeepSeek R1 7B') - Number(x.a.model === 'DeepSeek R1 7B'),
      );
      total += Math.max(
        schedule(group('codex'), 3, k),
        schedule(group('cloud'), 4, k),
        schedule(local, j.council.localLanes || 1, k),
      );
    }
    return total;
  }
  function readable([low, high]) {
    const unit = high < 90000 ? 1000 : high < 180000 ? 5000 : high < 600000 ? 15000 : 60000;
    const scale = unit === 1000 ? 1000 : 60000;
    const a =
        (Math.max(1, Math.floor(low / Math.min(unit, low < 60000 ? 1000 : unit))) *
          Math.min(unit, low < 60000 ? 1000 : unit)) /
        scale,
      b = Math.max(a, (Math.ceil(high / unit) * unit) / scale);
    const label = (n) =>
      unit === 1000
        ? n + ' s'
        : n % 1 === 0
          ? n + ' min'
          : Math.floor(n) > 0
            ? Math.floor(n) + 'm ' + Math.round(60 * (n % 1)) + 's'
            : Math.round(n * 60) + ' s';
    return a === b
      ? label(a)
      : a % 1 === 0 && b % 1 === 0
        ? a + '–' + label(b)
        : label(a) + ' – ' + label(b);
  }
  function duration(ms) {
    const s = Math.floor(Math.max(0, ms) / 1000),
      z = (n) => String(n).padStart(2, '0');
    return (
      (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + z(Math.floor(s / 60) % 60) + ':' + z(s % 60)
    );
  }
  function estimate(j, jobs, now = Date.now()) {
    const history = list(jobs),
      active = elapsed(j, now),
      live = j.state === 'Bezig',
      ready = j.state === 'Klaar';
    const done = j.team.filter((t) => t.state === 'Klaar').length;
    const planning =
      (j.council && !j.council.prepared && j.team[0]?.model === 'Universe') ||
      (j.parallel && j.team.length === 1);
    const rates = liveScale(j);
    const items = j.team.map((a) => {
      if (!['Bezig', 'Wacht'].includes(a.state)) return { a, range: [0, 0], n: 0 };
      const pred = predict(history, j, a),
        rate = rates.get(lane(a.model));
      if (rate && a.stage === 1 && pred.n === 0) pred.range = pred.range.map((n) => n * rate);
      const running =
        a.state === 'Bezig' && a.start ? Math.max(0, now - (a.attemptStart || a.start)) : 0;
      return {
        a,
        range: remaining(pred.range, running),
        n: pred.n,
        overdue: running > pred.range[1],
      };
    });
    const pending = items.filter((t) => ['Bezig', 'Wacht'].includes(t.a.state));
    const trained = pending.filter((t) => t.n).length;
    const left = [0, 1].map((k) => makespan(j, pending, k));
    const status = planning ? 'Team samenstellen…' : !pending.length ? 'Afronden…' : null;
    const note = items.some((t) => t.overdue)
      ? 'Een stap loopt uit. De raming is bijgesteld.'
      : !trained
        ? rates.size
          ? 'Bijgesteld met de snelheid van dit team.'
          : 'Eerste raming op basis van model, taak en capaciteit.'
        : trained + ' van ' + pending.length + ' resterende stappen gebruiken eerdere looptijden.';
    return {
      elapsed: active,
      done,
      ranges: items.map((x) => x.range),
      range: readable,
      live,
      left,
      trained,
      note,
      rest: live ? status || readable(left) : ready ? '0 s' : '—',
      total: live
        ? status || readable(left.map((t) => t + active))
        : ready
          ? duration(active)
          : '—',
    };
  }
  const api = { estimate, begin, finish, elapsed, lane, readable, duration };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else scope.UniverseETA = api;
})(globalThis);
