// An unfinished round is owned by the local server. A browser tab only observes it.
// The marker never includes prompts, provider credentials or quota exceptions.
const fs = require('node:fs'),
  path = require('node:path');
const { randomUUID } = require('node:crypto');
const MIN = 60000;
function create(dir, now, slot = 0) {
  const file = path.join(
    dir,
    slot ? 'learning-session-' + slot + '.json' : 'learning-session.json',
  );
  function write(value) {
    fs.writeFileSync(file + '.tmp', JSON.stringify(value), { mode: 0o600 });
    fs.renameSync(file + '.tmp', file);
  }
  function make(limit, auto, design, withoutCodex = false, continuous = false) {
    const start = now();
    return {
      id: randomUUID(),
      start,
      end: continuous ? null : start + limit * MIN,
      ...(continuous ? { continuous: true } : {}),
      auto: auto === true,
      design: design === true,
      withoutCodex: withoutCodex === true,
    };
  }
  function persist(round, status, reason = 'active') {
    const { id, start, end, auto, design } = round;
    const { checked, added, updated = 0, failed, reviews = 0 } = status;
    const marker = {
      id,
      start,
      end,
      auto,
      design,
      reason,
      checked,
      added,
      updated,
      failed,
      reviews,
    };
    if (round.continuous) {
      marker.continuous = true;
      if(reason==='active'){marker.checkedAt=now();marker.waiting=!!status.phase?.startsWith('Geen nieuwe');}
    }
    marker.withoutCodex = round.withoutCodex === true;
    marker.attempts = status.attempts || {};
    if (reason === 'active' && round.topics?.length) marker.topics = round.topics;
    write(marker);
  }
  function read() {
    if (!fs.existsSync(file)) return;
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (
      !value ||
      !/^[a-f0-9-]{36}$/.test(value.id) ||
      !Number.isSafeInteger(value.start) ||
      (value.continuous === true
        ? value.end !== null
        : !Number.isSafeInteger(value.end) ||
          value.end - value.start < MIN ||
          value.end - value.start > 120 * MIN) ||
      value.start > now() ||
      typeof value.auto !== 'boolean' ||
      typeof value.design !== 'boolean' ||
      !['active', 'stopped', 'finished', 'error', 'timeout', 'undone'].includes(value.reason) ||
      ![value.checked, value.added, value.updated, value.failed, value.reviews].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      )
    )
      throw Error('Ongeldige voortgang');
    if (value.withoutCodex !== undefined && typeof value.withoutCodex !== 'boolean')
      throw Error('Ongeldige modelkeuze');
    if (
      value.attempts !== undefined &&
      (!value.attempts ||
        Array.isArray(value.attempts) ||
        typeof value.attempts !== 'object' ||
        Object.entries(value.attempts).some(
          ([k, n]) =>
            !['codex', 'pilot', 'google', 'router', 'local', 'ollama', 'claude'].includes(k) ||
            !Number.isSafeInteger(n) ||
            n < 0,
        ))
    )
      throw Error('Ongeldige tellers');
    if (value.topics !== undefined) {
      if (!Array.isArray(value.topics)) throw Error('Ongeldig onderwerp');
      value.topics = require('./learning-topics.cjs').parse(value.topics.join(','));
    }
    return value;
  }
  return { make, persist, read };
}
// Explicit update only. A normal stop must still forget topics and stay stopped.
function resumeCheckpoint(active, stopped, now = Date.now()) {
  if (
    active.reason !== 'active' ||
    stopped.reason !== 'stopped' ||
    (active.end !== null && active.end <= now) ||
    ['id', 'start', 'end', 'withoutCodex', 'auto', 'design'].some(
      (k) => active[k] !== stopped[k],
    ) ||
    ['checked', 'added', 'updated', 'failed', 'reviews'].some((k) => stopped[k] < active[k])
  )
    throw Error('De ronde komt niet overeen met het herstelpunt.');
  return { ...stopped, reason: 'active', topics: active.topics?.slice() };
}
module.exports = { create, resumeCheckpoint };
