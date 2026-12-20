// Derive a fresh, global score from retained evidence. Never increment a stored counter.
const rewards = { knowledge: 2, tasks: 10, repairs: 15, tests: 5, reuse: 5, approvals: 20 };
const aliases = new Map(
  Object.entries({
    Frontendontwikkelaar: 'Frontend',
    Backendontwikkelaar: 'Backend',
    'Roblox Studio-ontwikkelaar': 'Roblox',
    AI: 'AI-ontwikkeling',
    Database: 'Gegevensbeheer',
  }),
);
const nameOf = (name) => aliases.get(name) || name;
function progress(xp) {
  const level = Math.floor(Math.sqrt(xp / 20));
  return { xp, level, floor: 20 * level ** 2, next: 20 * (level + 1) ** 2 };
}
function prefer(roles, scores) {
  const xp = ([id]) => scores?.get(nameOf(id)) || 0;
  return roles.slice().sort((a, b) => xp(b) - xp(a));
}
function calculate(rows, jobs, links, owners = new Map()) {
  const byAgent = new Map(),
    events = new Set(),
    completed = new Set(),
    credited = new Set();
  const valid = (name) =>
    typeof name === 'string' && name.trim() && !['Universe', 'Jij'].includes(name);
  function add(name, kind, id) {
    name = nameOf(name);
    if (!valid(name) || !id) return;
    const event = JSON.stringify([kind, id]);
    if (events.has(event)) return;
    events.add(event);
    if (!byAgent.has(name)) byAgent.set(name, { id: name, xp: 0, points: {} });
    const score = byAgent.get(name);
    score.points[kind] = (score.points[kind] || 0) + rewards[kind];
    score.xp += rewards[kind];
  }
  const task = (name, id) => add(name, 'tasks', [id, nameOf(name)]);
  const visible = new Map(),
    identities = new Map(),
    rejected = new Set();
  for (const row of rows) {
    if (row.hidden || !row.key || !valid(row.agent)) continue;
    if (row.review === 'fix') {
      if (row.turn)
        rejected.add(JSON.stringify([row.turn, nameOf(row.originalAgent || row.agent)]));
      continue;
    }
    visible.set(row.key, row);
    if (row.type === 'Bron') {
      const text = (row.text || '').trim().normalize('NFC').replace(/\s+/g, ' ');
      if (!text || identities.has(row.key)) continue;
      identities.set(row.key, text);
      add(row.agent, 'knowledge', text);
    }
    if (row.type === 'Resultaat' && row.review === 'good')
      add(row.agent, 'approvals', row.source || row.key);
  }
  for (const job of jobs) {
    if (!job.id || job.empty || credited.has(job.id)) continue;
    credited.add(job.id);
    const c = job.council || {},
      team = job.team || [];
    const done = job.state === 'Klaar';
    const root = job.rootId || job.id;
    const leader = team.at(-1)?.name;
    const project = job.project && job.folder ? job.folder : root;
    if (done) {
      completed.add(job.id);
      for (const a of [...team, ...(c.workers || [])]) {
        if (
          a.state === 'Klaar' &&
          a.model !== 'Universe' &&
          !rejected.has(JSON.stringify([job.id, nameOf(a.name)]))
        )
          task(a.name, job.id);
      }
    }
    if (job.selfEdit) {
      for (const step of c.steps || []) {
        if (!done && step.state !== 'Getest') continue;
        for (const e of Object.values(step.evidence || {})) {
          if (typeof e?.assertion !== 'string' || !e.filename) continue;
          const owner =
            e.author || owners.get(e) || require('../ai/specialist-team.cjs').lead(step.title);
          add(owner, 'tests', [root, 'update', e.assertion.trim()]);
          if (done) for (const who of [e.author, ...(e.helpers || [])]) task(who, job.id);
        }
        if (done) {
          for (const r of step.resolvedIssues || [])
            add(r.author || leader, 'repairs', [root, r.id]);
          // Older releases kept failure filenames but not repair authors.
          // Require a successful final suite and a completed repair queue.
          if (step.state === 'Getest' && c.passed > 0 && !step.repairs?.length)
            for (const [file, count] of Object.entries(step.repairCounts || {}))
              if (count > 0) add(leader, 'repairs', [root, file]);
        }
      }
    }
    if (!done) continue;
    const failed = new Set();
    for (const round of job.studio?.tests || []) {
      for (const check of round.checks || []) {
        if (!check.name) continue;
        if (check.pass === false) failed.add(check.name);
        if (check.pass !== true) continue;
        const key = [root, 'studio', check.name];
        add(leader, 'tests', key);
        if (failed.has(check.name)) add(leader, 'repairs', key);
      }
    }
    for (const id of c.testIds || []) add(leader, 'tests', [project, 'project', id]);
    for (const id of c.fixedTests || [])
      if (c.testIds?.includes(id)) add(leader, 'repairs', [project, 'project', id]);
  }
  for (const link of links) {
    if (!completed.has(link.turn)) continue;
    for (const key of link.from) {
      const row = visible.get(key);
      if (!row || row.turn === link.turn) continue;
      add(row.agent, 'reuse', [link.turn, identities.get(key) || row.source || key]);
    }
  }
  return [...byAgent.values()].map((score) => ({ ...score, ...progress(score.xp) }));
}
module.exports = { calculate, progress, prefer, nameOf, rewards };
