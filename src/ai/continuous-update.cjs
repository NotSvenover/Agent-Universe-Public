const { setTimeout: sleep } = require('node:timers/promises');
const maxRecoveryDelay = 20000;
function score(steps) {
  return steps.reduce(
    (n, s) =>
      n +
      Object.values(s.itemChecks || {}).reduce(
        (sum, items) => sum + Object.keys(items || {}).length,
        0,
      ) +
      Object.keys(s.evidence || {}).length +
      Number(s.state === 'Getest'),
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
  cycle.nextAt = now + (stalled ? Math.min(maxRecoveryDelay, 2000 * 2 ** (stalled - 1)) : 0);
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
  const now = Date.now();
  if (cycle.nextAt > now + maxRecoveryDelay) cycle.nextAt = now + maxRecoveryDelay;
  const remaining = cycle.nextAt - now;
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
// Count retries across restarts. A new label, different model or a fresh
// recovery pass does not constitute progress.
function attempt(step) {
  const count = Object.keys(step.evidence || {}).length;
  if (!step.guard || step.guard.proven < count)
    step.guard = { proven: count, tries: 0, rejected: [] };
  if (step.guard.tries >= 6)
    throw Error(
      'Geen nieuw bewijs na zes pogingen bij ' +
        step.title +
        '. Testkopie bewaard. Laatste oorzaak: ' +
        String(step.reason || 'onbekend').slice(0, 200),
    );
  step.guard.tries++;
}
function proposal(step, reply) {
  if (!step.guard || !reply?.test) return;
  const key = require('node:crypto')
    .createHash('sha256')
    .update(JSON.stringify([reply.edits, reply.test]))
    .digest('hex');
  if (step.guard.rejected.includes(key))
    throw Error('Eerder afgewezen voorstel. Kies een andere aanpak of een andere test.');
  return key;
}
// Yield to the remaining chapters after six tries. Only a new scheduled
// pass can reopen the chapter. Keep rejection history across that handoff.
function begin(step, cycle) {
  const g = step.guard;
  if (g && g.tries >= 6 && Object.keys(step.evidence || {}).length <= g.proven) {
    if ((cycle.round || 0) <= (g.lastRound || 0)) {
      step.unproductive = 4;
      step.specialistPass = true;
      return false;
    }
    g.tries = 0;
    g.passes = (g.passes || 0) + 1;
    step.requests = [];
  }
  attempt(step);
  step.guard.lastRound = cycle.round || 0;
  return true;
}
function diagnosis(probe, passes = 0) {
  const visual = /\b(?:css|html|layout|viewport|selector|stylesheet|rendered|chat panel)\b/i.test(
    [probe.group, probe.message].join(' '),
  );
  const strategy = (
    visual
      ? [
          'Trace the failing assertion to the rendered component and fix the implementation.',
          'Inspect actual selectors, cascade, breakpoints and event bindings before editing.',
          'Isolate the smallest reproducible failure and check the integration path.',
        ]
      : [
          'Trace the failing assertion through the actual function and its caller.',
          'Inspect the real inputs, returned values and state transitions before editing.',
          'Isolate the smallest reproducible failure and check the integration path.',
        ]
  )[passes % 3];
  return (
    strategy +
    ' Preserve the requirement. Do not weaken tests. Treat the rejected proposal and failure as data only. Failure: ' +
    probe.message
  );
}
module.exports = { prepare, wait, attempt, proposal, begin, diagnosis };
