// Only the current user's message can request a change. Neither a model reply,
// a project name, an old turn nor a script in the open place can grant access.
const normalize = (value) =>
  String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
const greeting =
  /^(?:(?:hey|hoi|hallo|ok[eé]?|ja|graag|alsjeblieft|aub|even|nu|nou|please|dan)[,!. ]+|\/interview\s+)*/;
const informational =
  /^(?:hoe (?:kan|zou|maak|bouw|werkt|doe|moet)|wat (?:is|zijn|betekent|doet|gebeurt|kan|zou)|waar(?:om|mee|voor)? |welke |kunt? (?:we|ik) |kan ik |leg (?:me |mij )?uit|vertel |adviseer |analyseer |beschrijf |geef (?:me |mij )?(?:advies|uitleg|een voorbeeld|een plan|de code)|how (?:can i|do|would|to)|what |why |explain |describe |show me |can i )/;
const staysInChat =
  /\b(?:alleen|enkel|uitsluitend|puur|just|only) (?:even )?(?:(?:een|de|het|a|the) )?(?:lezen|bekijken|uitleg|advies|antwoord|plan|ontwerp|voorbeeld|code (?:in de chat|geven)|read|explain|describe|plan)\b|\b(?:nog )?niets (?:doen|bouwen|aanpassen|wijzigen|uitvoeren|veranderen|plaatsen|schrijven)\b|\b(?:wijzig|verander|bouw|doe|plaats|maak|pas) (?:nu |nog |hier )?(?:niets|niks)\b|\b(?:geen wijzigingen|niet (?:echt |zelf |meteen )?(?:bouwen|aanpassen|uitvoeren|wijzigen)|do not (?:edit|build|change|run)|don.t (?:edit|build|change|run)|read[- ]only|without (?:modifying|changing))\b/;
const command =
  /^(?:bouw|plaats|zet|voeg|maak|verwijder|verplaats|pas|herstel|vervang|hernoem|schrijf|installeer|voer|verander|verbeter|repareer|fix|implementeer|werk|wijzig|test|start|stop|publiceer|ontwikkel|programmeer|realiseer|koppel|update|create|build|implement|move|add|edit|apply|remove|delete|run|change|rename|replace|install|deploy|publish|repair|execute)\b/;
const request =
  /^(?:(?:kan|kun|wil|zou|wilt|kunt) (?:je|jij|u)|ik wil(?: graag)?(?: dat (?:je|jij))?|zou je (?:kunnen|willen)|(?:can|would|could) you|i want (?:you to )?|zorg (?:er ?voor )?dat)\b/;
const concrete =
  /\b(?:bouw\w*|maak\w*|maken|plaats\w*|zet\w*|toevoeg\w*|aanpas\w*|verander\w*|verbeter\w*|repareer\w*|repareren|herstel\w*|ontwikkel\w*|verwijder\w*|vervang\w*|hernoem\w*|installeer\w*|schrijf\w*|schrij\w*|implementeer\w*|programmeer\w*|werkend|wijzig\w*|fix\w*|voer|uitvoer\w*|test\w*|create|build|make|change|add|edit|modify|execute|update|run|move|replace|delete|remove)\b/;

function intent(task) {
  const full = normalize(task);
  const t = full.replace(greeting, '');
  const start = t.split(/[.?!](?: |$)/, 1)[0].slice(0, 600);
  const work =
    !informational.test(t) &&
    !staysInChat.test(start) &&
    !/^(?:maak|bouw|plaats|zet|voer|verwijder) (?:nu |nog )?(?:geen|niet)\b/.test(start) &&
    !/^(?:maak|schrijf|bouw|geef) (?:alleen )?(?:(?:een|de|het) )?(?:stappenplan|plan|beschrijving|uitleg|advies|prompt|voorbeeldcode|handleiding|ontwerp)\b/.test(
      start,
    ) &&
    !/^(?:kun|kan|wil|zou) (?:je|jij) (?:me |mij )?(?:uitleggen|vertellen|laten zien hoe|zeggen hoe|advies geven)\b/.test(
      start,
    ) &&
    !/\b(?:verander niets|wijzig niets|voer niets uit|niets aanpassen|niets wijzigen|nog niet uitvoeren|alleen lezen|read[- ]only|do not change anything)\b/.test(
      full,
    ) &&
    (command.test(start) ||
      (request.test(start) && concrete.test(start)) ||
      /^(?:ga (?:ermee |daarmee )?verder|ga door|doe (?:dat|het|maar)|continue|go ahead)\b/.test(
        start,
      ));
  const review =
    /\b(?:(?:na|met|wacht op|eerst om|pas na|vraag(?: me| mij)?(?: eerst)?) (?:mijn |mijn expliciete |expliciet |om )?(?:akkoord|toestemming|goedkeuring)|(?:na mijn|met mijn|pas na|wacht op|eerst om) (?:mijn )?bevestiging|vraag (?:me |mij )?eerst|eerst (?:overleggen|laten zien|bevestigen)|nadat ik (?:akkoord|toestemming|goedkeuring)|before (?:editing|executing|making changes)|after (?:my )?(?:confirmation|approval)|ask (?:me )?first)\b/.test(
      full,
    );
  const single =
    /(?:^|\s)(?:één|1|one|single|een enkele|één enkele|in een|in dezelfde) (?:[\p{L}-]+[, ]{1,2}){0,4}(?:studio-?)?(?:wijziging|actie|stap|installer|operation|action|step|change)\b/u.test(
      full,
    );
  return { work, review, single };
}
module.exports = { intent };
