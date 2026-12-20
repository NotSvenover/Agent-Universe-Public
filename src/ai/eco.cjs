// Plan only the optional advice. Explicit team requests, provider exclusions,
// the writer, tests and quota checks stay in the normal execution path.
function decide(j, prefs, quick) {
  const setting = prefs.eco || 'auto';
  if (setting === 'off' || j.teamRequested || j.codexAssist || j.canva) return null;
  const sensitive =
    j.task.length >= 180 ||
    j.edit ||
    j.selfEdit ||
    j.studio ||
    j.files?.length ||
    j.media?.length ||
    /\b(bouw|implementeer|onderzoek|vergelijk|architectuur|multiplayer|migratie|refactor|beveiliging|security|debug|test|review|analyse\w*|strategie|diagnose|bereken|wiskunde|risico|explain in detail|analy[sz]e|compare|onderzoek|complex|uitgebreid)\b/i.test(
      j.task,
    );
  if (setting !== 'on' && (!quick || prefs.mode !== 'auto' || sensitive)) return null;
  const trivial =
    /^(?:hoi|hallo|hey|goedemorgen|goedenavond|dank(?:je|jewel| u)?|bedankt|thanks|hi|hello)[!.? ]*$/i.test(
      j.task.trim(),
    );
  return {
    setting,
    cap: sensitive ? 2 : trivial ? 0 : 1,
    compact: !sensitive,
    reason: sensitive ? 'Gerichte hulp' : trivial ? 'Begroeting' : 'Korte vraag',
    calls: 0,
    characters: 0,
  };
}
function limit(others, policy) {
  if (!policy) return others;
  const unique = [...new Set(others)];
  const cap = policy.cap;
  const chosen = unique.slice(0, cap);
  policy.omitted = others.length - chosen.length;
  return chosen;
}
function uniqueAdvice(rows) {
  const seen = new Set();
  return rows.filter((r) => {
    const key = r.result.trim().replace(/\s+/g, ' ');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
module.exports = { decide, limit, uniqueAdvice };
