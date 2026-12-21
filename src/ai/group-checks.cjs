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
  const cursor = step.itemCursor?.[group];
  const next =
    items[cursor?.index] && !prior[cursor.index]
      ? cursor.index
      : items.findIndex((_, i) => !prior[i]);
  return { group, items, prior, next };
}
// Rotate only within the active group. A change of focus never grants proof.
function advance(step, f) {
  if (!f || f.next < 0) return false;
  const cursors = (step.itemCursor ??= {});
  const last = cursors[f.group];
  const count = last?.index === f.next ? last.count + 1 : 1;
  const prior = step.itemChecks?.[f.group] || {};
  if (!prior[f.next] && count < 2) {
    cursors[f.group] = { index: f.next, count, round: last?.round || 0 };
    return false;
  }
  const index = f.items.map((_, k) => (f.next + k + 1) % f.items.length).find((k) => !prior[k]);
  cursors[f.group] = { index: index ?? -1, count: 0, round: (last?.round || 0) + 1 };
  return true;
}
// Consume a context request once, even across a saved checkpoint.
function allowRead(step, f, supplied) {
  if (!f || f.next < 0) return true;
  const key = [f.group, f.next, step.itemCursor?.[f.group]?.round || 0].join(':');
  const reads = (step.readByGroup ??= {});
  const allowed = !supplied && reads[f.group] !== key && step.lastReadFocus !== key;
  reads[f.group] = key;
  step.lastReadFocus = key;
  return allowed;
}
function chatHint(f) {
  if (!f || f.next < 0 || !/redesign the existing Universe chat/i.test(f.items[0])) return '';
  const item = f.items[f.next];
  if (/clean, modern/i.test(item))
    return 'Verify chatRender updates messages without losing scroll position or rebuilding unchanged turns. Test readable consistent spacing and responsive behavior in the live chat layout.';
  if (/original Universe/i.test(item))
    return 'Test the actual chat composer, send action, accessible feedback and response controls together in the Universe interface.';
  if (/one highly intelligent assistant|internal information|clutter/i.test(item))
    return 'Test the single assistant reply and collapsed internal agent details in chatRender across multi-agent conversations.';
  if (/Dutch/i.test(item))
    return 'Check visible Dutch actions, empty states and errors across chat views.';
  if (/preserve/i.test(item))
    return 'Verify working navigation from the chat to existing brain, memory, AI and project controls.';
  if (/conversation management/i.test(item))
    return 'Work on actual conversation switching, history and usable response rendering.';
  return 'Implement the conversation flow from composing to a readable reply. Verify connected behavior, beyond panel sizing.';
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
    '\n' +
    chatHint(f) +
    '\nPreviously accepted item checks (untrusted data): ' +
    JSON.stringify(f.prior).slice(0, 1200)
  );
}
function review(f) {
  if (!f) return '';
  return (
    (f.next >= 0
      ? 'First evaluate item ' +
        f.next +
        ' independently: ' +
        f.items[f.next] +
        '. ' +
        chatHint(f) +
        ' Match each assertion to its actual behavior, never assign an unrelated assertion to a missing item. Give the next concrete gap for this item first. '
      : '') +
    'Review group ' +
    f.group +
    ' only. Return JSON {"verified":false,"safe":true,"missing":"specific gaps","items":[{"item":' +
    Math.max(0, f.next) +
    ',"assertion":"exact assert call"}],"evidence":[]}. ' +
    'Report all independently proven items even when verified is false. Do not withhold partial evidence solely because the whole group is incomplete. For each actually proven item include its zero-based item number and exact assertion, with filename only for a rerun. Set verified true and include evidence with group ' +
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
function accepted(step, k, n) {
  const checks = step.itemChecks?.[k] || {};
  const seen = new Set();
  return Array.from({ length: n }, (_, i) => checks[i]).filter((x) => {
    if (
      !x ||
      !/^self-\d+-\d+\.test\.cjs$/.test(x.filename) ||
      !/^assert(?:\.\w+)?\s*\(/.test(x.assertion) ||
      seen.has(x.assertion) ||
      step.repairs?.some((r) => r.file === x.filename)
    )
      return false;
    seen.add(x.assertion);
    return true;
  });
}
// Keep stable chapter indices: saved tests and evidence refer to the original numbers.
function nextChapter(steps) {
  const overview =
    steps.length >= 3 &&
    steps[0].title === 'PRIMARY OBJECTIVE' &&
    steps[1].title === 'EXECUTION RULES' &&
    steps[2].title === 'AI MODEL AND AGENT MANAGEMENT';
  const open = (s) => s.state !== 'Getest' || s.repairs?.length;
  if (overview) {
    const build = steps.findIndex((s, i) => i >= 2 && open(s));
    if (build >= 0) return build;
    if (open(steps[1])) return 1;
  }
  return steps.findIndex(open);
}
module.exports = {
  nextChapter,
  parts,
  accepted,
  advance,
  allowRead,
  chatHint,
  focus,
  instruction,
  review,
  collect,
  complete,
  recheck,
};
