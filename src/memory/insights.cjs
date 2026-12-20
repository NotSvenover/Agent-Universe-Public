// Extractive memory: retain a few literal, self-contained pieces of the final response.
// This runs locally and cannot add a new factual claim to a response.
const segmenter = new Intl.Segmenter('nl', { granularity: 'sentence' });
const fold = (s) =>
  String(s || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const boiler =
  /^(?:ja|nee|prima|dank|ok[eé]?|tuurlijk|natuurlijk|graag gedaan|duidelijk|helemaal goed|goede vraag|bedankt|super|zeker|ik ga|ik zal|ik kan|ik heb|ik zou|ik raad|het spijt|sorry|hier (?:is|zijn|heb)|laat (?:het |me )?weten|als je wil|zal ik|kun je|wil je|jij vroeg|je vroeg|de vraag|jouw vraag|gebruiker|user|opdracht|antwoord van|let me know|sure|here is|you asked|i will|i can|i have|klaar|gereed|gelukt|geen resultaat|geen antwoord|er is geen antwoord|geen informatie|niets te melden|er ging iets mis|dat kan ik niet|opgeslagen in|de bestandscontrole)\b/i;
const temporary =
  /\b(?:misschien|wellicht|mogelijkerwijs|waarschijnlijk|volgens mij|ik denk|onzeker|niet zeker|vermoedelijk|kan niet bevestigen|geen toegang|geen tests|niet getest|niet geverifieerd|bezig met|nog bezig|momenteel|vandaag|gisteren|morgen|deze week|deze maand|resterende tokens|tokens over|geen actuele meting|ik weet het niet|ik weet niet|nog niet uitgevoerd|niet uitgevoerd|probably|possibly|currently|not sure|not tested|todo)\b/i;
const durableKnowledge = /\b(?:technische kennis|technisch vereiste|tijdcomplexiteit|ruimtecomplexiteit|transactie(?:s)?|indexering|referentiële integriteit|raceconditie|race condition|deadlock|idempotent(?:ie)?|atomiciteit|time complexity|space complexity|transaction isolation)\b/i;
const successfulStrategy = /\b(?:succesvol toegepast|bleek effectief|bleek betrouwbaar|werkte goed|werkte betrouwbaar|heeft het probleem opgelost|loste het probleem op|leverde een stabiele oplossing op|proved effective|worked reliably|resolved the issue)\b/i;
const reusableTechnique = /\b(?:herbruikbare (?:functie|techniek|methode|component)|memoïsatie|memoization|debouncing|throttling|dependency injection|exponentiële backoff|exponential backoff|parameterized queries|geparametriseerde queries|lazy loading|object pooling)\b/i;
const explicitPreference = /\b(?:mijn voorkeur|jouw voorkeur|uw voorkeur|de voorkeur van de gebruiker|geeft de voorkeur aan|werkt het liefst met|kiest bij voorkeur voor|prefereert|user preference|prefers to use)\b/i;
const priority = new RegExp(
  [
    /\b(?:voorkeur\w*|standaard\w*|gekozen|besluit|afspraak|afgesproken|bewaart|opgeslagen|instelling|bevat|vereist|gebruikt|ondersteunt|betekent|bepaalt|werkt|oorzaak|oplossing|herstelt|hersteld|verholpen|voorkomt|zodat|omdat|daardoor|belangrijk|nodig|alleen|altijd|nooit|maximaal|ten minste|minimaal|default|because|requires|supports|prevents|uses|fixed|solution)\b/i,
    durableKnowledge,
    successfulStrategy,
    reusableTechnique,
    explicitPreference,
  ].map((pattern) => pattern.source).join('|'),
  'i',
);
const statement =
  /\b(is|zijn|heeft|hebben|wordt|worden|staat|staan|kan|kunnen|leidt|ligt|draait|zit|moet|past|valt|geldt|maakt|blijft|kost|duurt|bestaat|bevat|kookt|bevriest|heet|eindigt|begint|komt|verschilt|veroorzaakt|voorkomt|isn.t|are|has|keeps|makes|needs|runs)\b/i;
const echo =
  /\b(?:(?:de |een )?(?:gebruiker|klant|user) (?:wil|vroeg|vraagt|zei|heeft gevraagd|asked|wants)|(?:jij|je|u) (?:vroeg|vraagt|wilt|zocht|zei|hebt gevraagd|had gevraagd)|(?:jouw|uw|je|de) (?:eerdere |vorige |oorspronkelijke )?(?:vraag|opdracht|prompt|verzoek) (?:was|luidt|is|gaat|betrof)|you (?:want|asked|requested|said)|(?:the |your )?(?:original |previous )?(?:prompt|question|request) (?:was|is))\b/i;
const question =
  /^(?:wat|wie|welk|welke|waar|waarom|waartoe|waarmee|waardoor|waarvoor|wanneer|hoe\w*|van wie|op welke|kunnen we|kan ik|kan je|kan jij|kun je|wil je|zou je|mag ik|moet ik|is het mogelijk|when|who|what|where|which|how|why|do you|would you|could you|can you|can i)\b/i;
const status =
  /^(?:ik |wij |we |i |je kunt me|je kan me|er (?:zijn|is) geen (?:test|bestand|wijziging)|tests? (?:geslaagd|uitgevoerd)|opgeslagen in|de vorige versie staat in je lokale back-ups|de opdracht (?:is|werd)|resultaat van|bezig|volgende stap|uitgevoerd|codecontrole|invoer|conclusie: *$|antwoord: *$|samengevat\s*[:.]?$)/i;
function insights(text, task = '') {
  if (typeof text !== 'string' || !text.trim()) return [];
  const prior = fold(task),
    candidates = [],
    seen = new Set();
  let index = 0,
    skipQuote = false;
  const cleaned = text
    .slice(0, 60000)
    .replace(/\x60{3}[\s\S]*?(?:\x60{3}|$)/g, '\n')
    .replace(/~~~[\s\S]*?(?:~~~|$)/g, '\n')
    .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '\n')
    .replace(/\[([^\]]{1,160})\]\([^)]+\)/g, '$1')
    .replace(/\*\*|__|\x60/g, '');
  for (let line of cleaned.split(/\r?\n/)) {
    line = line.trim();
    if (
      /^(?:#{1,6}\s*)?(?:oorspronkelijke |jouw |de |laatste )?(?:vraag|opdracht|prompt|gebruiker|user|question|invoer)\s*:?\s*$/i.test(
        line,
      )
    ) {
      skipQuote = true;
      continue;
    }
    if (!line || /^#|^(antwoord|oplossing)\b/i.test(line)) skipQuote = false;
    if (
      skipQuote ||
      !line ||
      /^(?:#|>|\||[{[]|https?:|[-_=]{2,}|(?:vraag|antwoord van|opdracht|prompt|gebruiker|user|question)\s*:)/i.test(
        line,
      )
    )
      continue;
    line = line.replace(/^(?:[-*•✓✅]|\d{1,2}[.)])\s+/u, '').trim();
    for (const { segment } of segmenter.segment(line)) {
      const s = segment.trim().replace(/^[\p{Extended_Pictographic}\s]+/u, '');
      const normalized = fold(s),
        words = normalized.split(' ');
      const pair = /^(?:[\p{L}][\p{L} -]{2,36}):\s+\S.{1,68}$/u.test(s);
      if (
        s.length < (pair ? 8 : 18) ||
        s.length > 340 ||
        words.length < (pair ? 2 : 3) ||
        seen.has(normalized) ||
        prior.includes(normalized)
      )
        continue;
      if (
        new Set(words).size < Math.min(3, words.length) ||
        (words.length >= 15 && new Set(words).size < words.length * 0.36)
      )
        continue;
      if (
        /[?？]|[:…]$|\[privé\]|\[sleutel verwijderd\]|\[lokaal adres\]|@[\w-]+\.\w+|(?:[A-Z]:[\\/]|https?:\/\/)|(?:\d[\s-]*){10,}/i.test(
          s,
        ) ||
        boiler.test(s) ||
        temporary.test(s)
      )
        continue;
      if (
        /[؟]|\[REDACTED\]|^\s*(?:\[?\d\d?:\d\d|\w+:\/\/)|\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/i.test(
          s,
        )
      )
        continue;
      if (question.test(normalized) || status.test(s) || echo.test(s)) continue;
      if (/^(?:["“‘«'»]|(?:opdracht|vraag|prompt|question|request|user)\s*[:—-])/i.test(s))
        continue;
      if (
        /^(?:dit|dat|hij|zij|het|deze|daar|zo|it|this|they)\s+(?:is|werkt|kan|zijn|was|doet|wordt|gaat|are|can)\b/i.test(
          s,
        )
      )
        continue;
      let score = 0;
      if (priority.test(s)) score += 4;
      if (
        /\b(standaard\w*|voorkeur\w*|afgesproken|oorzaak|oplossing|vereist|hersteld|verholpen|besluit)\b/i.test(
          s,
        )
      )
        score += 2;
      if (statement.test(s)) score += 2;
      if (
        /^(?:ondertiteling|broncode|projectmap|bestanden|logo|kleuren|afbeeldingen|video|interface|opslag|database|opmaak) (?:in|op|onder|boven|met)\b/i.test(
          s,
        )
      )
        score += 2;
      if (
        /\b\d+(?:[.,]\d+)?\s*(?:°[CF]|km|kg|m\/s|cm|m²|MB\/s|GB\/s|kHz|kWh|vol[t]?|jaar|graden|dagen|maanden)\b/i.test(
          s,
        )
      )
        score += 3;
      if (
        /\b\d+(?:[.,]\d+)?\s*(?:%|gb|mb|px|fps|seconden|minuten|uur|ms|keer|per|kb|hz)\b/i.test(s)
      )
        score += 3;
      if (/\b[\w-]+\.(?:py|cjs|js|ts|css|html|gd|rs|md|json|lua|cs)\b/i.test(s)) score += 2;
      if (/^[^:]{2,48}:\s+\S+/.test(s)) score += 2;
      if (s.length >= 35 && s.length <= 205) score++;
      if (score < 2) continue;
      seen.add(normalized);
      candidates.push({
        s,
        score,
        index: index++,
        words: new Set(words.filter((w) => w.length > 3)),
      });
    }
  }
  const selected = [];
  for (const item of candidates.sort((a, b) => b.score - a.score || a.index - b.index)) {
    if (selected.length >= 3) break;
    if (selected.reduce((n, r) => n + r.s.length, 0) + item.s.length > 610) continue;
    if (
      selected.some(
        (prev) =>
          [...item.words].filter((w) => prev.words.has(w)).length >=
          0.75 * Math.max(1, Math.min(item.words.size, prev.words.size)),
      )
    )
      continue;
    selected.push(item);
  }
  return selected.sort((a, b) => a.index - b.index).map((x) => x.s);
}
module.exports = { insights, fold };
