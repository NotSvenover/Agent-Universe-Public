// Route responsibilities to existing specialist names, keeping language roles intact.
const fields = [
  ['Software architecture', 'Architect', 'Trace component boundaries and shared contracts.'],
  ['Frontend development', 'Frontend', 'Check browser event handlers and UI state.'],
  ['Backend development', 'Backend', 'Verify service behavior and error handling.'],
  ['UI and UX design', 'Designer', 'Review interaction flow and visual feedback.'],
  ['Database and data management', 'Gegevensbeheer', 'Check data integrity and persistence.'],
  ['Memory management', 'Gegevensbeheer', 'Check memory ownership, retrieval and invalidation.'],
  ['AI orchestration', 'AI-ontwikkeling', 'Check routing, model availability and fallback.'],
  ['Performance optimization', 'Optimalisatie', 'Measure hot paths and redundant work.'],
  ['Accessibility', 'Toegankelijkheid', 'Verify keyboard and assistive technology access.'],
  ['Security', 'Beveiliging', 'Check permissions and input validation.'],
  ['Testing', 'Tester', 'Design executable regression tests.'],
  ['Code review', 'Reviewer', 'Check the patch for regressions and missing coverage.'],
  ['Integration', 'Integratie', 'Verify interfaces and cross-module behavior.'],
];
function match(text) {
  const lower = text.toLowerCase();
  return fields
    .filter(([topic]) => new RegExp('\\b' + topic.toLowerCase() + '\\b').test(lower))
    .sort(([a], [b]) => lower.indexOf(a.toLowerCase()) - lower.indexOf(b.toLowerCase()));
}
function responsibility(goal, item) {
  if (!item) return;
  const topic = item.replace(/^[-*]\s+/, '').trim();
  const field = fields.find(([label]) => label.toLowerCase() === topic.toLowerCase());
  if (!field || !/assign relevant responsibilities to specialists including:/i.test(goal)) return;
  const list = goal
    .split(/assign relevant responsibilities to specialists including:/i)[1]
    .trim()
    .split(/\r?\n\s*\r?\n/)[0];
  if (!list.split(/\r?\n/).some((line) => line.trim() === item.trim())) return;
  return field;
}
module.exports = { match, responsibility };
