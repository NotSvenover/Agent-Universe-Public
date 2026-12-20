const { setTimeout: sleep } = require('node:timers/promises');
function score(steps) {
  return steps.reduce(
    (n, s) => n + Object.keys(s.evidence || {}).length + Number(s.state === 'Getest'),
    0,
  );
}
function prepare(steps, goals, cycle, now = Date.now()) {
  if (steps.every((s) => s.state === 'Getest')) return false;
  const work = score(steps);
  const stalled =
    cycle.best === undefined || work > cycle.best ? 0 : Math.min(6, (cycle.stalled || 0) + 1);
  cycle.best = Math.max(work, cycle.best || 0);
  cycle.stalled = stalled;
  cycle.round = (cycle.round || 0) + 1;
  cycle.nextAt = now + (stalled ? Math.min(900000, 30000 * 2 ** (stalled - 1)) : 0);
  for (const [i, s] of steps.entries()) {
    if (s.state === 'Getest') continue;
    const missing = goals[i].map((_, k) => k).filter((k) => !s.evidence?.[k]);
    s.readExtension = false;
    s.specialistPass = true;
    s.finalReview = false;
    if (s.repairs?.length) {
      s.unproductive = 2;
      continue;
    }
    if (!missing.length) {
      s.unproductive = 4;
      continue;
    }
    // Work on one distinct gap per chapter so a difficult chapter cannot starve the rest.
    const prev = missing.indexOf(s.focusIndex);
    const index = missing[(prev + 1) % missing.length];
    if (s.focusIndex !== index || s.requestAt !== s.attempts) s.requests = [];
    s.focusIndex = index;
    s.focusedAttempts = Object.fromEntries(missing.map((k) => [k, true]));
    s.unproductive = 2;
    s.focusRound = cycle.round;
  }
  return true;
}
async function wait(cycle, signal, update, delay = sleep) {
  signal.throwIfAborted();
  const remaining = cycle.nextAt - Date.now();
  if (remaining > 0) {
    update(
      'Automatisch verder om ' +
        new Date(cycle.nextAt).toLocaleTimeString('nl-NL') +
        ' · ronde ' +
        cycle.round,
    );
    await delay(remaining, undefined, { signal });
  }
  signal.throwIfAborted();
}
module.exports = { prepare, wait };
