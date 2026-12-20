const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { create } = require('../src/learning/learning.cjs');
const tick = () => new Promise((r) => setImmediate(r));
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-renew-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const read = async (s) =>
  'The ' +
  s.title +
  ' feature processes application components without blocking background requests.';
test('Restoring an interrupted round keeps the same id, end, unique sources and original undo point', async (t) => {
  let time = Date.now();
  const dir = folder(t),
    restored = folder(t);
  const initial = create(dir, { now: () => time, read });
  const first = initial.action({ key: 'start', limit: 3, auto: true });
  await tick();
  fs.cpSync(dir, restored, { recursive: true });
  initial.action({ key: 'stop' });
  await tick();
  const saved = initial.rows().map((r) => r.key);
  time += 80000;
  const asked = [];
  const next = create(restored, {
    now: () => time,
    read: async (src) => {
      asked.push(src.key);
      return read(src);
    },
  });
  next.resume();
  try {
    await tick();
    const data = next.state();
    assert.equal(data.resumed, true);
    assert.equal(data.id, first.id);
    assert.equal(data.end, first.end);
    assert.equal(data.checked, 8);
    assert.equal(data.total, 8);
    assert.ok(asked.every((k) => !saved.includes(k)));
    next.resume();
    assert.equal(next.state().checked, 8);
  } finally {
    next.action({ key: 'stop' });
    await tick();
  }
  const stopped = create(restored, { now: () => time, read });
  stopped.resume();
  assert.equal(stopped.state().running, false);
  assert.equal(stopped.state().phase, 'Handmatig gestopt');
  stopped.action({ key: 'undo' });
  assert.equal(stopped.rows().length, 0);
});
test('Completed, expired, unreadable and manually stopped rounds never start when loading a page', async (t) => {
  let time = Date.now(),
    access = 0;
  const dir = folder(t),
    copy = folder(t);
  const e = create(dir, { now: () => time, read });
  e.action({ key: 'start', limit: 1 });
  fs.cpSync(dir, copy, { recursive: true });
  e.action({ key: 'stop' });
  await tick();
  time += 60001;
  for (const d of [dir, copy]) {
    const n = create(d, {
      now: () => time,
      read: async () => {
        access++;
      },
    });
    n.resume();
    assert.equal(n.state().running, false);
    assert.equal(n.action({ key: 'status' }).running, false);
    fs.writeFileSync(path.join(d, 'learning-session.json'), '{');
    n.resume();
    assert.ok(!n.busy());
  }
  assert.equal(access, 0);
});
test('A focused round keeps the selection and deadline on restart and discards the topic after Stop', async (t) => {
  const dir = folder(t),
    restored = folder(t),
    topics = ['CSS Grid', 'Roblox'];
  const requests = [];
  const plan = async (terms, list) => {
    requests.push(terms);
    return { queue: list.slice(0, 8), failed: [], missing: [] };
  };
  const first = create(dir, { read, plan });
  const start = first.action({ key: 'start', limit: 2, topics: topics.join(', '), design: true });
  try {
    await tick();
    fs.cpSync(dir, restored, { recursive: true });
  } finally {
    first.action({ key: 'stop' });
    await tick();
  }
  const next = create(restored, { read, plan });
  next.resume();
  try {
    await tick();
    assert.deepEqual(requests, [topics, topics]);
    assert.equal(next.state().end, start.end);
    assert.equal(next.state().checked, 8);
    assert.equal(next.state().added, 8);
  } finally {
    next.action({ key: 'stop' });
    await tick();
  }
  const marker = JSON.parse(fs.readFileSync(path.join(restored, 'learning-session.json')));
  assert.equal(marker.reason, 'stopped');
  assert.equal(marker.topics, undefined);
});
test('Een ronde zonder Codex bewaart de blokkade, tellers en eindtijd over serverherstart', async (t) => {
  const dir = folder(t),
    restored = folder(t),
    options = {
      read,
      review: async (batch, signal, stats) => {
        stats.attempts.local = (stats.attempts.local || 0) + 1;
        return [];
      },
    };
  const first = create(dir, options);
  const start = first.action({ key: 'start', limit: 60, withoutCodex: true });
  try {
    await tick();
    assert.equal(first.state().withoutCodex, true);
    fs.cpSync(dir, restored, { recursive: true });
  } finally {
    first.action({ key: 'stop' });
    await tick();
  }
  const next = create(restored, options);
  next.resume();
  try {
    await tick();
    const restoredState = next.state();
    assert.equal(restoredState.end, start.end);
    assert.equal(start.end - start.start, 3600000);
    assert.equal(restoredState.withoutCodex, true);
    assert.deepEqual(restoredState.attempts, { local: 2 });
  } finally {
    next.action({ key: 'stop' });
    await tick();
  }
  assert.throws(() => next.action({ key: 'start', limit: 1, withoutCodex: 'false' }));
  assert.equal(next.action({ key: 'start', limit: 1 }).withoutCodex, false);
  next.action({ key: 'stop' });
  await tick();
});
test('A source reached twice is counted as an update, never as an extra point', async (t) => {
  const dir = folder(t);
  let time = Date.now(),
    changed = false;
  const open = () =>
    create(dir, {
      now: () => time,
      read: async (s) =>
        (await read(s)).replace('application', changed ? 'updated' : 'application'),
    });
  for (const run of [0, 1]) {
    const e = open();
    e.action({ key: 'start', limit: 1 });
    await tick();
    e.action({ key: 'stop' });
    await tick();
    assert.equal(e.state().total, 4);
    assert.equal(e.state().added, run ? 0 : 4);
    assert.equal(e.state().updated, run ? 4 : 0);
    changed = true;
    time += 86401000;
    // Restore the same catalogue cursor for the second day.
    const file = path.join(dir, 'learning.json');
    const snapshot = JSON.parse(fs.readFileSync(file));
    snapshot.turn = 0;
    fs.writeFileSync(file, JSON.stringify(snapshot));
  }
});

test('Expliciete overdracht behoudt onderwerpen, modelkeuze en laatste voortgang', () => {
  const { resumeCheckpoint } = require('../src/learning/learning-session.cjs');
  const active = {
    id: 'a',
    reason: 'active',
    end: 500,
    topics: ['Go'],
    checked: 4,
    withoutCodex: true,
  };
  const stopped = { ...active, reason: 'stopped', checked: 7, topics: undefined };
  assert.deepEqual(resumeCheckpoint(active, stopped, 100), { ...active, checked: 7 });
  for (const change of [{ id: 'b' }, { withoutCodex: false }, { checked: 1 }])
    assert.throws(() => resumeCheckpoint(active, { ...stopped, ...change }, 100));
  assert.throws(() => resumeCheckpoint(active, stopped, 500));
});

test('Doorlopend leren overleeft de tijdgrens en herstart, handmatig stoppen blijft definitief', async (t) => {
  let time = Date.now();
  const dir = folder(t),
    copy = folder(t),
    options = { now: () => time, read };
  const first = create(dir, options);
  const started = first.action({ key: 'start', limit: 120, continuous: true, withoutCodex: true });
  try {
    await tick();
    assert.equal(started.end, null);
    fs.cpSync(dir, copy, { recursive: true });
  } finally {
    first.action({ key: 'stop' });
    await tick();
  }
  time += 4 * 3600000;
  const next = create(copy, options);
  next.resume();
  try {
    await tick();
    const live = next.state();
    assert.equal(live.running, true);
    assert.equal(live.id, started.id);
    assert.equal(live.end, null);
    assert.equal(live.withoutCodex, true);
    assert.ok(live.checked > 0);
  } finally {
    next.action({ key: 'stop' });
    await tick();
  }
  const stopped = create(copy, options);
  stopped.resume();
  assert.equal(stopped.state().running, false);
});
