// UI intent only. The server independently checks the selected project, its
// permissions, and the original files before any write.
(function () {
  function projectEdit(text) {
    const t = String(text || '')
      .trim()
      .normalize('NFKC')
      .toLowerCase()
      .replace(/^\/interview\b\s*/, '')
      .replace(/^(?:(?:nou|oke|oké|ja|even|effe|hoi|hey|dus|graag|ehm|uhm|yo|please)[,!. ]+)+/, '')
      .replace(/\s+/g, ' ');
    const first = t.split(/[.!?](?: |$)/, 1)[0].slice(0, 800);
    if (
      !first ||
      /^(?:hoe |waarom |waar |wat |welke |leg |analyseer |controleer |explain |how |why |what |can i |kan ik |zou ik |is het |geef (?:advies|uitleg)|laat (?:me )?zien )/.test(
        t,
      )
    )
      return false;
    if (
      /\b(?:niet (?:aanpassen|wijzigen|bouwen|verwijderen|uitvoeren|schrijven)|geen (?:wijzigingen|aanpassingen)|(?:niets|niks) (?:wijzigen|aanpassen|doen|uitvoeren)|(?:verander|pas|wijzig|maak|bouw|schrijf) (?:nu |nog )?(?:niets|niks|geen)|no edits|without changing|alleen (?:een )?(?:uitleg|advies|plan|voorbeeld|in de chat|de code)|doe dit niet|do not change|don't change|read[- ]only)\b/.test(
        t,
      )
    )
      return false;
    const sentence = first.replace(
      /^(?:(?:kan|kun|wil|zou) (?:je|jij) |(?:can|could|would) you |ik wil (?:graag )?(?:dat (?:je|jij) )?)(?:(?:nu|meteen|even|effe|graag|gewoon|ook|voor mij|alvast) )*/,
      '',
    );
    if (
      /^(?:schrijf|maak|bedenk|geef) (?:me |mij )?(?:een |een grote |een mega |het |de )?(?:prompt|uitleg|plan|stappenplan|voorbeeld|advies|beschrijving|lijst|samenvatting)\b|\b(?:uitleggen|vertellen|uitleg geven|laten zien hoe|zeggen hoe)\b/.test(
        sentence,
      )
    )
      return false;
    if (
      /^(?:maak|fix|bouw|voeg|pas|verander|verbeter|herstel|implementeer|verwijder|vervang|zet|update|schrijf|ontwerp|optimaliseer|wijzig|repareer|hernoem|verplaats|ontwikkel|programmeer|installeer|add|build|create|implement|change|remove|replace|refactor|write|improve|modify|edit|rename)\b/.test(
        sentence,
      )
    )
      return true;
    if (
      /^zorg (?:er ?voor )?dat\b/.test(sentence) ||
      /\b(?:los (?:het|dat|dit) op|fix (?:het|dit|dat)|pas (?:dit|het|dat) aan)\b/.test(t)
    )
      return true;
    if (sentence === first) return false;
    return /\b(?:aanpas(?:t|sen)|maak[t]?|maken|fix(?:t|en)|toevoeg(?:t|en)|verbeter(?:t|en)|bouw(?:t|en)|verander(?:t|en)|herstel(?:t|len)|implementeert|implementeren|schrijf[t]?|schrijven|vervang(?:t|en)|ontwerp(?:t|en)|bijwerk(?:t|en)|opslaa?t|opslaan|wijzig(?:t|en)|optimaliseer[t]?|optimaliseren|repareert|repareren|verwijder(?:t|en)|te bouwen)\b/.test(
      sentence,
    );
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = projectEdit;
  else window.projectEdit = projectEdit;
})();
