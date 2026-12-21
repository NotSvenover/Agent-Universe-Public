const groups = require('./group-checks.cjs');
const { split } = require('../projects/self-plan.cjs');
const { requirements } = require('./self-work.cjs');

module.exports = function updateProgress(j) {
  const steps = j.council?.steps;
  if (!j.selfEdit || !steps?.length || !(j.selfTask || j.task)) return null;
  const parts = split(j.selfTask || j.task);
  if (parts.length !== steps.length) return null;
  const active = groups.nextChapter(steps);
  let total = 0,
    proven = 0,
    checked = 0,
    items = 0,
    ready = 0,
    gaps = 0,
    chapter;
  for (const [i, part] of parts.entries()) {
    const step = steps[i],
      goals = requirements(part.goal);
    let count = 0,
      size = 0;
    for (const [k, goal] of goals.entries()) {
      const n = groups.parts(goal).length;
      total++;
      size += n;
      if (step.evidence?.[k]) {
        proven++;
        count += n;
        continue;
      }
      const accepted = groups.accepted(step, k, n);
      count += accepted.length;
      if (accepted.length === n) {
        if (step.groupReviews?.[k]?.missing) gaps++;
        else ready++;
      }
    }
    if (i === active)
      chapter = { number: i + 1, checked: count, items: size };
    items += size;
    checked += count;
  }
  return { proven, total, checked, items, ready, gaps, chapter };
};
