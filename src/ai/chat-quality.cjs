function failure(e) {
  const s = String(e?.message || '');
  if (actions.has(s)) return s;
  if (/ENOTFOUND|ECONNRESET|ECONNREFUSED|fetch failed|network error/i.test(s))
    return 'Verbinding mislukt';
  if (/EACCES|EPERM|permission denied/i.test(s)) return 'Toegang geweigerd';
  if (/dagbudget|reserve voor vandaag/i.test(s)) return 'Dagbudget beschermd';
  if (/reserve|codex.*limiet|tegoed/i.test(s)) return 'Codex-reserve';
  if (/interview|verduidelijk/i.test(s)) return 'Verduidelijking nodig';
  if (/timed out|timeout|time.out|tijds/i.test(s) || e?.name === 'TimeoutError')
    return 'Tijd verstreken';
  if (/503/.test(s)) return 'Tijdelijk overbelast';
  if (/429|insufficient credits|quota exceeded|usage limit|rate.limit|budget/i.test(s))
    return 'Limiet bereikt';
  if (/403|401|auth|log in|not logged in|login|aanmeld/i.test(s)) return 'Controleer aanmelding';
  if (/404|model.*not.*(found|supported)/i.test(s)) return 'Model niet beschikbaar';
  if (/syntax|bruikbaar|voorstel|json|wijziging|bestand|origineel/i.test(s))
    return 'Geen geldige wijziging';
  return 'Geen bruikbaar antwoord';
}

const guidance =
  'Begin met de uitkomst of de eerstvolgende handeling. Volg het gevraagde formaat exact. Houd simpele antwoorden kort. Leg bij een probleem uit wat vaststaat, wat nog onzeker is en hoe je de oplossing controleert. Gebruik concrete details uit deze chat. Beweer alleen dat iets is gewijzigd of getest als daar bewijs voor is.';
function validate(value) {
  if (typeof value !== 'string') throw Error('Geen antwoord');
  let text = value.trim();
  while (/^<think>/i.test(text)) {
    const end = text.toLowerCase().indexOf('</think>');
    if (end < 0) throw Error('Geen antwoord');
    text = text.slice(end + 8).trim();
  }
  if (!text) throw Error('Geen antwoord');
  if (
    /^(error:|please log in|not logged in|authentication required|insufficient credits|rate limit|quota exceeded|usage limit|you.re out of|no task was supplied)/i.test(
      text,
    )
  ) {
    throw Error(failure(Error(text)));
  }
  return text;
}
const actions = new Map([
  ['Controleer aanmelding', 'Open AI-netwerk en meld de dienst opnieuw aan.'],
  [
    'Tijd verstreken',
    'Het model reageerde te laat. Probeer een kortere opdracht of kies een ander model.',
  ],
  ['Tijdelijk overbelast', 'De dienst is tijdelijk druk. Probeer het later of kies een andere AI.'],
  ['Limiet bereikt', 'Kies een AI met beschikbaar tegoed of wacht op de reset.'],
  ['Dagbudget beschermd', 'Kies een beschikbare AI zonder Codex of wacht op het nieuwe dagbudget.'],
  ['Codex-reserve', 'Ga verder zonder Codex of wacht tot er weer tegoed is.'],
  [
    'Verbinding mislukt',
    'Controleer de verbinding met de dienst in AI-netwerk en probeer het opnieuw.',
  ],
  ['Toegang geweigerd', 'Controleer de toegang tot de gekozen map of dienst.'],
  ['Model niet beschikbaar', 'Kies in AI-netwerk een beschikbaar model.'],
  ['Geen geldige wijziging', 'Selecteer het doelbestand en beschrijf wat er moet veranderen.'],
]);
function explain(reason) {
  return actions.has(reason)
    ? reason + '. ' + actions.get(reason)
    : 'Controleer in AI-netwerk welke modellen beschikbaar zijn en probeer het opnieuw.';
}
module.exports = { guidance, validate, failure, explain };
