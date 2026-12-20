// Each outstanding group gets its own bounded pass, even across a restart.
// No reassignment on transport errors, while repairing a regression or on resume alone.
function schedule(step, targets) {
  if (step.state === 'Getest' || step.repairs?.length || !(step.unproductive >= 4)) return false;
  const pending = targets.map((_, i) => i).filter((i) => !step.evidence?.[i]);
  if (!pending.length) return false;
  const seen = (step.focusedAttempts ??= {});
  const index = pending.find((i) => !seen[i]);
  if (index === undefined) return false;
  seen[index] = true;
  step.focusIndex = index;
  step.unproductive = 2;
  step.readExtension = false;
  if (!step.requests?.length || step.requestAt !== step.attempts) step.requests = [];
  step.reason =
    'Focus only on group ' +
    index +
    '. Verify existing behavior first. Use one minimal integrated change if necessary. Supply executable tests for every item in this group. ' +
    (step.reason || '').slice(-400);
  return true;
}
function current(step, targets) {
  const i = step.focusIndex;
  return Number.isInteger(i) && targets[i] && !step.evidence?.[i]
    ? 'Group ' + i + ' ' + targets[i]
    : '';
}
module.exports = { schedule, current };
