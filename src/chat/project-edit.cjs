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
  projectEdit.self = function self(text, history = [], execute = false) {
    const t = text.trim();
    if (/^\/universe\s+/i.test(t)) return t.slice(10);
    if (
      /\b(?:niet (?:doen|aanpassen|uitvoeren|toepassen)|niets (?:wijzigen|aanpassen)|geen wijzigingen|alleen uitleg|via universe|clipverse)\b/i.test(
        t,
      )
    )
      return '';
    const update = /\bupdate[- ]?knop\b/i;
    const direct =
      /^(?:(?:kan|kun|wil|zou) je |ik wil dat je )?(?:verbeter|verander|update|fix|optimaliseer|maak|pas|herstel|voeg|zorg|repareer|wijzig)\b/i;
    if (
      (direct.test(t) ||
        (/^(?:(?:kan|kun|wil|zou) je |ik wil dat je )/i.test(t) && projectEdit(t))) &&
      !/\b(?:niet|nooit|geen|advies|uitleg|prompt)\b/i.test(t) &&
      (/\b(jezelf|universe)\b/i.test(t) || update.test(t))
    )
      return t;
    if (
      !/^(?:doe (?:dat|dit|het)(?: maar)?|pas (?:dat|dit|het) toe|voer (?:dat|dit|het) uit|fix (?:dat|dit|het)|geef jezelf (?:deze )?schrijftoegang|do it|apply this|fix it|continue|pas dit toe|doe dat|fix dit)[.! ]*(?:\nAanvulling van de gebruiker\b|$)/i.test(
        t,
      ) &&
      !/(?:\bin plaats van dit te vertellen moet je dit (?:gewoon )?toepassen|\bgeef jezelf (?:deze )?schrijftoegang)[.! ]*$/i.test(
        t,
      )
    )
      return '';
    if (!execute && /^doe dat$/i.test(t) && history[0]?.standalone && history[0].selfEdit && history[0].state === 'Klaar' && !history[0].studio && !history[0].project) return history[0].task;
    for (const prev of history.slice(0, 6)) {
      if (prev.studio || prev.project || !prev.standalone) break;
      const task = prev.task?.trim() || '';
      if (!task || (prev.selfEdit && prev.state === 'Klaar')) break;
      if(/\b(?:niet|geen|nooit|niets|advies|uitleg|prompt|via universe|clipverse)\b/i.test(task))break;
      if (
        (direct.test(task) || projectEdit(task)) &&
        (update.test(task) || /\b(?:jezelf|universe)\b/i.test(task)) &&
        !/\b(?:niet|geen|nooit|clipverse)\b/i.test(task)
      )
        return task;
      if (prev.selfEdit && prev.state === 'Fout') return prev.selfTask || task;
      if (!update.test(task) && !/^doe dat\b/i.test(task)) break;
    }
    return '';
  };
  projectEdit.folderConfirmation = (text) =>
    /^(?:(?:ik heb|heb ik)\s+)?(?:nu\s+)?(?:(?:de|een|mijn)\s+)?(?:project\s*)?(?:map|folder)\s+(?:nu\s+)?(?:geselecteerd|gekoppeld|gekozen|toegevoegd)[.! ]*$/i.test(String(text).trim());
  projectEdit.retry = (text, previous, scope) => {
    if (!projectEdit.folderConfirmation(text) || !previous?.edit || previous.state !== 'Fout' ||
        previous.selfEdit || previous.studio || previous.media?.length || previous.council?.changed?.length ||
        previous.files?.length || (previous.folder || '') !== (scope || '') ||
        projectEdit.folderConfirmation(previous.task) || !previous.task?.trim()) return '';
    return previous.task;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = projectEdit;
  else window.projectEdit = projectEdit;
})();
