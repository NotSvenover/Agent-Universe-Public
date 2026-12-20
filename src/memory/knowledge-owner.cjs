// Route by the most specific subject first. The reviewer is only a fallback.
const rules = [
  ['Broncontrole', /source verification|broncontrole|bronverificatie/],
  ['Feitencheck', /fact[- ]checking|feitencheck/],
  ['Testdata', /test data|testdata|test fixtures?/],
  ['Praktijktest', /end.to.end tests?|usability testing/],
  ['Kwaliteitszorg', /quality assurance|kwaliteitszorg/],
  ['Compatibiliteit', /backward compatibility|compatibiliteit/],
  ['Capaciteit', /capacity planning|load balancing|load testing/],
  ['Onderhoud', /refactoring|maintainability|onderhoudbaarheid/],
  ['Grenzen', /edge cases?|grensgevallen/],
  ['Kosten', /cost estimation|kostenraming|pricing models?/],
  ['Redacteur', /copywriting|eindredactie|proofreading/],
  ['Verheldering', /speech recognition|spraakherkenning/],
  ['Gebruikersdoel', /user intent|gebruikersdoel/],
  ['Randvoorwaarden', /requirements engineering|randvoorwaarden/],
  ['Vereenvoudiging', /code simplification|vereenvoudiging/],
  ['Volgorde', /dependency ordering|topological sort/],
  ['Commander', /task planning|taakplanning/],
  ['Manager', /project management|projectbeheer/],
  ['Implementatie', /implementation details|implementatiedetails/],
  ['Detailcontrole', /schema validation|formaatcontrole/],
  ['Samenhang', /consistency checks?|consistentiecontrole/],
  ['Alternatief', /trade.off analysis|alternatievenanalyse/],
  ['Uitleg', /technical writing|kennisoverdracht/],
  ['Toepassing', /praktijkvoorbeelden|worked examples/],
  ['Assistent', /conversational interfaces|gespreksvoering/],
  ['Privacy', /privacy|persoonsgegevens|personal data|anonymi[sz]ation/],
  [
    'Beveiliging',
    /security|beveilig\w*|veiligheid|authenticat\w*|authori[sz]\w*|autorisatie|csrf|xss|injection|exploit\w*|anti[- ]?cheat|permissions?|privileges?|saniti[zs]\w*|server[- ]side validation|encryption|trust boundar\w*|wachtwoord\w*|secrets?/,
  ],
  ['Toegankelijkheid', /accessibility|toegankelijk\w*|wcag|aria|screen readers?/],
  ['Speltest', /playtests?|play[- ]test|speltest\w*/],
  [
    'Spelfysica',
    /physics|spelfysica|collisions?|botsingen|raycast\w*|velocity|gravity|rigid body|constraints?/,
  ],
  ['Beeldregie', /cameras?|animati\w*|tweenservice|lighting|particle emitter\w*|keyframes?/],
  [
    'Spelontwerp',
    /game design|gameplay|level design|tycoon\w*|game economy|spelregels|spelontwerp|beloningen/,
  ],
  [
    'Tester',
    /unit[- ]?tests?|regressi\w*test\w*|integration tests?|automated testing|test runner|node:test|jest|vitest|behavioral tests?/,
  ],
  ['Reviewer', /code review|peer review|pull request review/],
  [
    'Optimalisatie',
    /performance|optimalis\w*|optimi[sz]\w*|profiling|latency|bottleneck\w*|prestaties|token efficiency/,
  ],
  [
    'Gegevensbeheer',
    /databases?|datastore\w*|sql\w*|indexeddb|opslag|persistence|gegevensbeheer|geheugen\w*|memor(?:y|ies)|deduplic\w*|duplicate\w*|duplicaten/,
  ],
  [
    'Backend',
    /backend|back-end|servers?|server[- ]side|endpoints?|middleware|express\.js|node\.js|http server|restful|rest api|websockets?|remoteevents?|remotefunctions?|serverscriptservice|task queue\w*|concurrent sessions?/,
  ],
  [
    'AI-ontwikkeling',
    /llms?|large language models?|machine learning|neural networks?|ai agents?|multi-agent|model selection|prompt engineering|embeddings?|inference|gemini|copilot|codex/,
  ],
  ['Architect', /architecture|architectuur|design patterns?|dependency injection|microservices?/],
  ['Integratie', /integration|integratie|webhooks?|api clients?|koppeling\w*|third[- ]party/],
  [
    'Frontend',
    /frontend|front-end|html\w*|css\w*|dom|react\w*|vue|svelte|responsive|browser\w*|web components?|user interface|screengui|gui|ui|visualization/,
  ],
  [
    'Designer',
    /typography|typografie|webdesign|web design|layout|colour palette|color palette|vormgeving|design system|ux/,
  ],
  ['Roblox', /roblox|workspace\.|game:getservice|humanoid\w*|terrain|studio scripting/],
  ['Luau Developer', /luau/],
  ['Herstel', /rollback|rollbacks|herstel\w*|recovery|backups?/],
  ['Betrouwbaarheid', /reliability|timeouts?|retry|fault tolerance/],
  ['Versiebeheer', /git|version control|versiebeheer|merg(?:e|ing) branches/],
  ['Diagnose', /debugging|stack trace|root cause/],
  ['Onderzoeker', /research|onderzoek\w*|source discovery|brononderzoek/],
  ['Analist', /statistics|statistiek\w*|data analysis|analytics/],
  [
    'Developer',
    /programming|programmeren|javascript|typescript|python|rust|java|lua|scripting|algorithms?|functions?|async|iterators?|compilers?|source code/,
  ],
].map(([name, re]) => [name, new RegExp('\\b(?:' + re.source + ')\\b', 'i')]);
function owner(source, text, fallback = 'Onderzoeker') {
  const { term, title, topic, area, url } = source;
  const urlPath = String(url || '')
    .split(/[?#]/)[0]
    .split('/')
    .slice(3)
    .join(' ')
    .replace(/[-_/]/g, ' ');
  for (const input of [[title, term, topic].filter(Boolean).join(' '), text, urlPath, area]) {
    if (!input) continue;
    const match = rules.find(([, re]) => re.test(String(input).slice(0, 1200)));
    if (match) {
      if (input !== text && ['Developer', 'Roblox', 'Onderzoeker'].includes(match[0]) && text) {
        const detail = rules.find(([, re]) => re.test(String(text).slice(0, 320)));
        if (detail && !['Developer', 'Onderzoeker'].includes(detail[0])) return detail[0];
      }
      return match[0];
    }
  }
  return fallback;
}
module.exports = { owner };
