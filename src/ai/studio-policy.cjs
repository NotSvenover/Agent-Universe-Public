// Routing and verdicts are restricted to the eligible models and supplied evidence.
function rank(models, complex) {
  const score = (m) => {
    if (m.includes('gpt-6.3-astra')) return 1;
    if (m.includes('Opus')) return 2;
    if (m.includes('Sonnet')) return 3;
    if (m.includes('gpt-')) return 4;
    if (m.includes('Gemini 4 Hydrogen')) return 5;
    if (m.includes('GitHub Copilot')) return 6;
    if (m.includes('Lite')) return 8;
    if (m.includes('Gemini')) return 7;
    return 99;
  };
  return complex ? models.slice().sort((a, b) => score(a) - score(b)) : models;
}
function needsImage(task) {
  const visual =
    /\b(city|wereld|visueel|visual|gebouw|asset|building|buildings|model|models|modellen|interface|scenery|decor|gamewereld|terrain|landschap|town|design|styling|lobby|tycoon|stad|assets|UI|world|map|game|decoratie|gebouwen)\b/i;
  const exclude = /^\b(alleen script|script only)\b/i;
  return visual.test(task) && !exclude.test(task);
}
function complete(e) {
  const open = (e.open || '').toString().toLowerCase().trim();
  return (
    e.actions > 0 &&
    e.goalsMet === true &&
    (['geen', 'none', 'n.v.t.'].includes(open) || !e.open) &&
    (!e.visual || e.imagePass === true) &&
    (!e.gameplay || e.played === true)
  );
}
module.exports = { rank, needsImage, complete };
