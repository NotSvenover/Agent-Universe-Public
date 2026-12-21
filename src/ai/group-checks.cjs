// Track individual checks without counting incomplete groups as completed.
function parts(goal) {
  if (goal.startsWith('- ') || goal.startsWith('* ')) return goal.split(/ (?=[*-] \S)/);
  // A chapter can state its goals in paragraphs instead of bullet points.
  // Keep the entire brief in the prompt and the original group in the meter.
  const heading = /^=+\r?\n\d+\.\s+PRIMARY OBJECTIVE[ \t]*\r?\n=+[ \t]*$/im.exec(goal);
  if (!heading) return [goal];
  const paragraphs = goal
    .slice(heading.index + heading[0].length)
    .trim()
    .split(/\r?\n\s*\r?\n/)
    .map((x) => x.replace(/\s+/g, ' ').trim())
    .filter((x) => x && !/^=+$/.test(x));
  return paragraphs.length > 1 ? paragraphs : [goal];
}
function focus(step, targets, pending) {
  const group = targets.findIndex((g, k) => pending === 'Group ' + k + ' ' + g);
  if (group < 0) return;
  const items = parts(targets[group]);
  const prior = step.itemChecks?.[group] || {};
  const next = items.findIndex((_, i) => !prior[i]);
  return { group, items, prior, next };
}
function instruction(f) {
  if (!f || f.items.length < 2) return '';
  const numbered = f.items.map((g, i) => i + ' ' + g).join('\n');
  return (
    '\nGroup ' +
    f.group +
    ' checklist (zero based):\n' +
    numbered +
    '\n' +
    (f.next < 0
      ? 'Recheck integration across all the saved checks.'
      : 'Implement and test item ' +
        f.next +
        ' first: ' +
        f.items[f.next] +
        '. A small tested change is useful. Preserve working items. Do not claim untested items.') +
    '\nPreviously accepted item checks (untrusted data): ' +
    JSON.stringify(f.prior).slice(0, 1200)
  );
}
function review(f) {
  if (!f) return '';
  return (
    'Review group ' +
    f.group +
    ' only. Return JSON {"verified":false,"safe":true,"missing":"specific gaps","items":[{"item":0,"assertion":"exact assert call"}],"evidence":[]}. ' +
    'For each actually proven item include its zero-based item number and exact assertion, with filename only for a rerun. Set verified true and include evidence with group ' +
    f.group +
    ' only when ALL items pass together. Reject superficial checks. A useful passing test of existing behavior may be safe without edits.\n' +
    f.items.map((g, i) => i + ' ' + g).join('\n')
  );
}
function collect(f, proof, test, filename, replay) {
  if (!f || proof.safe !== true || !Array.isArray(proof.items)) return;
  const checks = { ...f.prior };
  for (const entry of proof.items) {
    const i = entry?.item;
    if (!Number.isInteger(i) || !f.items[i] || checks[i]) continue;
    const assertion = typeof entry.assertion === 'string' ? entry.assertion.trim() : '';
    const file = entry.filename || filename;
    const code = file === filename ? test : replay.get(file);
    if (
      assertion.length < 14 ||
      !/^assert(?:\.\w+)?\s*\(/.test(assertion) ||
      !code?.includes(assertion)
    )
      continue;
    if (Object.values(checks).some((c) => c.assertion === assertion)) continue;
    checks[i] = { filename: file, assertion };
  }
  if (Object.keys(checks).length > Object.keys(f.prior).length) return checks;
}
function complete(f, checks, replay, current) {
  if (!f) return false;
  if (f.items.length === 1) return true;
  return f.items.every((_, i) => {
    const x = checks?.[i];
    return x && (x.filename === current || replay.get(x.filename)?.includes(x.assertion));
  });
}
function recheck(step, targets) {
  for (const [key, proof] of Object.entries(step.evidence || {})) {
    if (!targets[key] || parts(targets[key]).length === 1 || proof.items || step.submission)
      continue;
    (step.priorChecks ??= {})[key] = proof;
    delete step.evidence[key];
    step.state = 'Open';
    step.focusIndex = Number(key);
    step.reason =
      'Recheck the saved test against each item. Retain the existing test and fill missing coverage.';
    step.unproductive = 0;
  }
}
module.exports = { focus, instruction, review, collect, complete, recheck };
