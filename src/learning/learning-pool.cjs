const fs = require('node:fs'),
  path = require('node:path');
const { randomUUID } = require('node:crypto');
const { parse } = require('./learning-topics.cjs');
function pool(dir, now, worker, changed) {
  const file = path.join(dir, 'learning-queue.json');
  const sessions = Array.from({ length: 3 }, (_, n) => worker(n, finished));
  let waiting = [],
    last = sessions[0],
    paused = false;
  const live = () => sessions.filter((s) => s.busy());
  const describe = (s) => {
    const { id, start, end, topics, active, current, phase, checked, added, failed, withoutCodex } =
      s.state();
    return { id, start, end, topics, active, current, phase, checked, added, failed, withoutCodex };
  };
  function state() {
    const running = live();
    const rounds = running.map(describe);
    const main = (running[0] || last).state();
    const states = running.map((s, i) => (i === 0 ? main : s.state()));
    const distinct = (key) => {
      const set = new Set();
      for (let i = 0; i < states.length; i++) {
        const arr = states[i][key];
        if (Array.isArray(arr)) {
          for (let j = 0; j < arr.length; j++) set.add(arr[j]);
        }
      }
      return [...set];
    };
    const added = states.length
      ? states.reduce((sum, s) => sum + (s.added || 0), 0)
      : main.added || 0;
    const baseline = main.totalStoredKnowledge - added;
    return {
      ...main,
      capacity: sessions.length,
      rounds,
      waiting: waiting.map(({ ticket: id, topics, limit, withoutCodex, continuous }) => ({
        continuous,
        id,
        topics,
        limit,
        withoutCodex,
      })),
      active: rounds.flatMap((s) => s.active || []),
      current: rounds.flatMap((s) => s.current || []),
      activeAgents: distinct('activeAgents'),
      activeAIProviders: distinct('activeAIProviders'),
      currentResearchSubjects: distinct('currentResearchSubjects'),
      knowledgeGrowthPercentage: baseline > 0 ? (added / baseline) * 100 : 0,
    };
  }
  function persist() {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(waiting), { mode: 0o600 });
    fs.renameSync(tmp, file);
  }
  function normalize(x) {
    if (
      (x.continuous !== undefined && typeof x.continuous !== 'boolean') ||
      !Number.isInteger(x.limit) ||
      x.limit < 1 ||
      x.limit > 120 ||
      (x.withoutCodex !== undefined && typeof x.withoutCodex !== 'boolean')
    )
      throw Error('Controleer de duur en modelkeuze.');
    return {
      limit: x.limit,
      ...(x.continuous ? { continuous: true } : {}),
      auto: x.auto === true,
      design: x.design === true,
      topics: parse(x.topics ?? x.subjects).join(', '),
      withoutCodex: !!x.withoutCodex,
    };
  }
  function drain() {
    if (paused) return;
    while (waiting.length && live().length < sessions.length) {
      const x = waiting[0],
        s = sessions.find((v) => !v.busy());
      if (!sessions.some((v) => v.state().id === x.ticket)) {
        s.action({ ...x, key: 'start', join: true });
        last = s;
      }
      waiting.shift();
      persist();
    }
  }
  function finished(id) {
    last = sessions.find((s) => s.state().id === id) || last;
    try {
      drain();
    } catch {
      paused = true;
    }
    changed();
  }
  function resume() {
    if (live().length) return;
    for (const s of sessions) {
      s.resume();
      if (s.state().id && (s.state().start || 0) > (last.state().start || 0)) last = s;
    }
    if (!fs.existsSync(file)) return;
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!Array.isArray(data) || data.length > 24 || sessions[0].state().invalid) throw Error();
      waiting = data.map((x) => {
        if (!x || !/^[a-f0-9-]{36}$/.test(x.ticket)) throw Error();
        return { ...normalize(x), ticket: x.ticket };
      });
      drain();
    } catch {
      paused = true;
    }
  }
  function action(x) {
    if (x.key === 'status') return state();
    if (x.key === 'stop') {
      if (x.id) {
        const s = live().find((w) => w.state().id === x.id);
        if (s) s.action({ key: 'stop' });
        else if (waiting.some((w) => w.ticket === x.id)) {
          waiting = waiting.filter((w) => w.ticket !== x.id);
          persist();
        } else throw Error('Deze ronde is afgelopen.');
      } else {
        if (waiting.length) {
          waiting = [];
          persist();
        }
        for (const s of live()) s.action({ key: 'stop' });
      }
      changed();
      return state();
    }
    if (x.key === 'undo') {
      if (live().length || waiting.length) throw Error('Stop eerst alle leerrondes.');
      last = sessions[0];
      last.action({ key: 'undo' });
      return state();
    }
    if (!['start', 'enqueue'].includes(x.key) || paused)
      throw Error('Controleer de wachtrij van Verbeteren.');
    const input = normalize(x);
    if (x.key === 'start' && live().length && !input.topics)
      throw Error('Er loopt al een leerronde. Gebruik de wachtrij.');
    const id = randomUUID(),
      s = sessions.find((v) => !v.busy());
    if (s) {
      s.action({ ...input, key: 'start', ticket: id, join: live().length > 0 });
      last = s;
    } else {
      if (x.once) throw Error('Geef extra Codex pas vrij zodra deze ronde draait.');
      if (waiting.length >= 24) throw Error('De wachtrij is vol.');
      waiting.push({ ...input, ticket: id });
      persist();
    }
    changed();
    return { ...state(), startedId: id };
  }
  return {
    ...sessions[0],
    action,
    state,
    resume,
    busy: () => !!live().length || waiting.length > 0,
  };
}
module.exports = { pool };
