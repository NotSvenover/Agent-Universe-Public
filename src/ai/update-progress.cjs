const { split } = require('../projects/self-plan.cjs');
const { requirements } = require('./self-work.cjs');

module.exports = function updateProgress(j) {
  const steps = j.council?.steps;
  if (!j.selfEdit || !steps?.length || !(j.selfTask || j.task)) return null;
  const parts = split(j.selfTask || j.task);
  if (parts.length !== steps.length) return null;
  let total = 0,
    proven = 0;
  for (const [i, part] of parts.entries()) {
    const goals = requirements(part.goal);
    total += goals.length;
    proven += goals.filter((_, n) => steps[i].evidence?.[n]).length;
  }
  return { proven, total };
};
