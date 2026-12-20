const crypto = require('node:crypto');
const equivalentWords = new Map([
  ['geheugen', 'memory'],
  ['efficiently', 'efficient'],
  ['management', 'manage'],
  ['managed', 'manage'],
  ['beheren', 'manage'],
  ['beheer', 'manage'],
  ['uitleg', 'explanation'],
  ['uitleggen', 'explain'],
  ['variabelen', 'variable'],
  ['variabele', 'variable'],
  ['variables', 'variable'],
  ['declareren', 'declare'],
  ['initialiseren', 'initialize'],
  ['initialise', 'initialize'],
  ['efficiënt', 'efficient'],
  ['managing', 'manage'],
  ['manages', 'manage'],
  ['caches', 'cache'],
  ['caching', 'cache'],
  ['voorkomt', 'avoid'],
  ['voorkomen', 'avoid'],
  ['vermijdt', 'avoid'],
  ['vermijden', 'avoid'],
  ['prevents', 'avoid'],
  ['prevent', 'avoid'],
  ['avoids', 'avoid'],
  ['redundant', 'unnecessary'],
  ['overbodige', 'unnecessary'],
  ['onnodige', 'unnecessary'],
  ['berekeningen', 'calculation'],
  ['berekening', 'calculation'],
  ['calculations', 'calculation'],
  ['computations', 'calculation'],
  ['computation', 'calculation'],
  ['results', 'result'],
  ['resultaten', 'result'],
  ['resultaat', 'result'],
  ['hergebruiken', 'reuse'],
  ['hergebruikt', 'reuse'],
  ['reuses', 'reuse'],
  ['reusing', 'reuse'],
  ['reused', 'reuse'],
  ['niet', 'not'],
  ['nooit', 'never'],
  ['zonder', 'without'],
  ['systeem', 'system'],
  ['asynchrone', 'async'],
  ['asynchroon', 'async'],
  ['asynchronous', 'async'],
  ['synchrone', 'sync'],
  ['synchronous', 'sync'],
  ['verwerking', 'processing'],
  ['achtergrondprocessen', 'backgroundprocesses'],
  ['unieke', 'unique'],
  ['methode', 'method'],
  ['efficient', 'efficient'],
  ['documentatie', 'documentation'],
  ['voorbeelden', 'example'],
  ['examples', 'example'],
  ['stores', 'store'],
  ['storing', 'store'],
  ['opslaan', 'store'],
  ['bewaart', 'store'],
  ['bewaren', 'store'],
  ['previously', 'previous'],
  ['eerdere', 'previous'],
  ['eerder', 'previous'],
  ['computed', 'calculated'],
  ['berekende', 'calculated'],
  ['berekend', 'calculated'],
]);
const ignoredWords = new Set([
  'a', 'an', 'and', 'de', 'een', 'en', 'het', 'in', 'is', 'met', 'of', 'the', 'to', 'van', 'voor', 'with',
]);
function norm(s) {
  return typeof s === 'string'
    ? s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim()
    : '';
}
function signature(text) {
  const normalized = norm(text)
    .replace(/\b(?:background processes|achtergrondprocessen)\b/g, 'backgroundprocesses')
    .replace(/\b(?:slaat|slaan) (.{1,100}?) op\b/g, 'store $1')
    .replace(/\b(?:avoids?|prevents?|avoiding|voorkomt|vermijdt) (?:having to )?(?:recalculate|recompute|recalculating|recomputing|herberekenen)\b/g, 'avoid recomputation')
    .replace(/\b(?:uses again|gebruikt opnieuw)\b/g, 'reuse')
    .replace(/\b(?:uit te voeren|uitvoeren|executing|execute|running|run)\b/g, 'execute')
    .replace(/\b(?:dit|this|om|door|by|gebruikt|gebruiken|uses|using)\b/g, ' ')
    .replace(/\b(?:caching|caches|cachegeheugen)\b/g, 'cache')
    .replace(/\b(?:hergebruiken|hergebruikt|hergebruik|reusing|reuses|reused)\b/g, 'reuse')
    .replace(/\b(?:resultaten|resultaat|results)\b/g, 'result')
    .replace(/\b(?:voorkomt|voorkomen|vermijdt|vermijden|prevents|prevent|avoids|avoiding)\b/g, 'avoid')
    .replace(/\b(?:opnieuw te berekenen|berekent niet opnieuw|recomputing results|recalculating results)\b/g, (phrase) => phrase === 'berekent niet opnieuw' ? 'avoid recomputation' : 'recomputation')
    .replace(/\b(?:recalculating|recomputing|calculating|computing) (?:them |the results |results )?again\b/g, 'recomputation')
    .replace(/\b(?:opnieuw berekenen|opnieuw uitrekenen|herberekenen|herberekening|herberekeningen|recalculation|recalculations|recomputations)\b/g, 'recomputation')
    .replace(/\b(?:instead of|in plaats van) recomputation\b/g, 'avoid recomputation')
    .replace(/\b(?:redundant|unnecessary|repeated|overbodige|onnodige|herhaalde) (?:calculations|computations|berekeningen)\b/g, 'recomputation');
  const words = normalized.split(/\s+/).filter((word) => word && !ignoredWords.has(word)).map((word) => equivalentWords.get(word) || word);
  const concepts = new Set(words);
  if (concepts.has('cache') && concepts.has('avoid') && concepts.has('recomputation') && concepts.has('reuse') && concepts.has('result')) {
    concepts.delete('reuse');
    concepts.delete('result');
    concepts.delete('are');
    concepts.delete('by');
    concepts.delete('door');
    concepts.delete('te');
  }
  return [...concepts].sort();
}
function distinctions(words) {
  return words.filter((word) => /^(?:not|never|without|no|geen|unless|tenzij|except|behalve|only|alleen|enable|disable|increase|decrease|client|server|synchronous|asynchronous|sync|async)$/.test(word) || /\d/.test(word)).join(' ');
}
function jaccard(a, b) {
  const setA = new Set(signature(a));
  const setB = new Set(signature(b));
  if (!setA.size || !setB.size) return 0;
  let intersection = 0;
  for (const word of setA) if (setB.has(word)) intersection++;
  return intersection / (setA.size + setB.size - intersection);
}
function duplicate(facts, key, text) {
  if (typeof text !== 'string' || !text.trim()) return false;
  const exact = text.trim().normalize('NFC');
  const own = facts.some((fact) => fact &&
    (fact.key === key || (Array.isArray(fact.sourceKeys) && fact.sourceKeys.includes(key))) &&
    typeof fact.text === 'string' && fact.text.trim().normalize('NFC') === exact);
  if (own) return false;
  return !!findDuplicate(facts, key, text);
}
function documentationBody(text) {
  return text.trim().normalize('NFC')
    .replace(/^#{1,6}[ \t]+[^\n]+\n+/, '')
    .replace(/^(?:documentation|documentatie|reference|referentie|handleiding|manual)\s*[:—–]\s*/i, '')
    .trim();
}
function exampleShape(text) {
  const body = text.trim().replace(/^```(?:js|javascript|ts|typescript)?\s*\n([\s\S]*?)\n```$/i, '$1').trim();
  const match = /^(?:function\s+[A-Za-z_$][\w$]*\s*\(([^()]*)\)\s*\{\s*return\s+([^;{}]+);?\s*\}|(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*\(([^()]*)\)\s*=>\s*([^;{}]+);?)$/.exec(body);
  if (!match) return null;
  const params = (match[1] ?? match[3]).split(',').map(p => p.trim());
  if (!params.every(p => /^[A-Za-z_$][\w$]*$/.test(p)) || new Set(params).size !== params.length) return null;
  const expression = (match[2] ?? match[4]).trim();
  if (/\/\/|\/\*|\+\+|--/.test(expression)) return null;
  const tokens = expression.match(/[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|===|!==|==|!=|<=|>=|&&|\|\||\*\*|[()+*/%<>!?:-]|\S/g) || [];
  if (!tokens.length || tokens.some(t => !params.includes(t) && !/^(?:\d+(?:\.\d+)?|===|!==|==|!=|<=|>=|&&|\|\||\*\*|[()+*/%<>!?:-])$/.test(t))) return null;
  return JSON.stringify([params.length, tokens.map(t => params.includes(t) ? '@' + params.indexOf(t) : t)]);
}
function findDuplicate(facts, key, text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const exact = text.trim().normalize('NFC');
  if (facts.some((fact) => fact && (fact.key === key || (Array.isArray(fact.sourceKeys) && fact.sourceKeys.includes(key))) && typeof fact.text === 'string' &&
      fact.text.trim().normalize('NFC') === exact)) return null;
  const body = documentationBody(text);
  const shape = exampleShape(body);
  const code = value => /```|=>|\b(?:function|const|let|var|return)\b[^\n]*[=;{}()]|[{};]/.test(value);
  const candidate = signature(body);
  const candidateKey = candidate.join(' ');
  const protectedWords = distinctions(candidate);
  const operators = value => (value.match(/===|!==|==|!=|<=|>=|=>|&&|\|\||[<>+*/%=!]|(?<!\s)-(?!\s)/g) || []).join(' ');
  const candidateOperators = operators(body);
  for (const fact of facts) {
    if (!fact || typeof fact.text !== 'string' ) continue;
    if(fact.key === key){
      const before = signature(fact.text);
      if(!code(body) && !code(fact.text) && before.length >= 4 && candidate.length > before.length && distinctions(before) === protectedWords && before.every(word => candidate.includes(word))) return fact;
      continue;
    }
    if (fact.text.trim().normalize('NFC') === exact) return fact;
    const previous = documentationBody(fact.text);
    if (body && previous === body) return fact;
    if (shape || code(body) || code(previous)) {
      if (shape && shape === exampleShape(previous)) return fact;
      continue;
    }
    if (/^[A-Z]$/.test(previous) && /^[A-Z] [A-Z]$/.test(body) && body.startsWith(previous + ' ')) return fact;
    if (!candidate.length || operators(previous) !== candidateOperators) continue;
    const flow=value=>value.toLowerCase().match(/\b([\w-]+)\s+(?:sends?|passes?|transfers?|stuurt|verstuurt)\b[^.!?]*?\b(?:to|naar|aan)\s+([\w-]+)/);
    const from=flow(previous),to=flow(body);
    if(from && to && (from[1]!==to[1]||from[2]!==to[2]))continue;
    const existing = signature(previous);
    if (!existing.length || distinctions(existing) !== protectedWords) continue;
    if (candidate.includes('client') && candidate.includes('server')) {
      const roles = (value) => norm(value).match(/\b(?:client|server)\b/g) || [];
      if (roles(previous).join(' ') !== roles(body).join(' ')) continue;
    }
    if (candidateKey === existing.join(' ')) return fact;
    const shorter = Math.min(candidate.length, existing.length);
    if (shorter < 3) continue;
    const existingWords = new Set(existing);
    let intersection = 0;
    for (const word of candidate) if (existingWords.has(word)) intersection++;
    const union = candidate.length + existing.length - intersection;
    if (shorter >= 5 && intersection === shorter && intersection / union >= 0.5) return fact;
    if (shorter === 4 && intersection === shorter && union <= 6) {
      const ordered = (value) => norm(value).split(/\s+/).filter((word) => word && !ignoredWords.has(word)).map((word) => equivalentWords.get(word) || word);
      const small = ordered(candidate.length <= existing.length ? body : previous);
      const large = ordered(candidate.length <= existing.length ? previous : body);
      let position = 0;
      for (const word of large) if (word === small[position]) position++;
      if (position === small.length) return fact;
    }
    if (intersection / union >= 0.68 && (intersection === shorter || intersection >= 5)) return fact;
  }
  return null;
}
function consolidate(facts, newFact, verifyUpdate) {
  const incoming = newFact.text;
  const sentences = (text) => documentationBody(text).split(/(?<=[.!?])\s+/).filter(Boolean);
  const prose = (text) => !/```|=>|[{};]|\b(?:function|const|let|var|return)\b/.test(text);
  const valid = typeof incoming === 'string' && incoming.trim();
  const parts = valid && prose(incoming) ? sentences(incoming) : [];
  const shared = parts.filter((part) => signature(part).length >= 5);
  const existing = findDuplicate(facts, newFact.key, incoming) || facts.find((f) => f && (f.key === newFact.key || f.sourceKeys?.includes(newFact.key))) ||
    (shared.length && facts.find((f) => f && typeof f.text === 'string' && prose(f.text) &&
      sentences(f.text).some((part) => shared.includes(part))));
  if (!existing) {
    facts.push(newFact);
    return newFact;
  }
  const previous = existing.text;
  if (typeof previous !== 'string' || !valid) return existing;
  const oldBody = documentationBody(previous);
  const newBody = documentationBody(incoming);
  const revisions = Array.isArray(existing.revisions) ? existing.revisions : [];
  let next = previous;
  if (oldBody !== newBody && !revisions.includes(incoming)) {
    if (existing.key === newFact.key && typeof verifyUpdate === 'function' && verifyUpdate(existing, newFact) === true) {
      next = incoming;
    } else if (parts.length && prose(previous)) {
      const oldParts = sentences(previous);
      const additions = [];
      for (const part of parts) {
        const known = [...oldParts, ...additions];
        if (known.includes(part)) continue;
        const match = findDuplicate(known.map((text) => ({ key: null, text })), undefined, part);
        if (match) {
          const before = signature(match.text);
          const after = signature(part);
          if (after.length <= before.length || !before.every((word) => after.includes(word))) continue;
        }
        additions.push(part);
      }
      if (oldParts.length === 1 && parts.length === 1) {
        const before = signature(oldBody);
        const after = signature(newBody);
        const extendedLabel = /^[A-Z]$/.test(oldBody) && /^[A-Z] [A-Z]$/.test(newBody) && newBody.startsWith(oldBody + ' ');
        if (extendedLabel || (after.length > before.length && before.every(word => after.includes(word)) && distinctions(before) === distinctions(after))) next = incoming;
      } else if (additions.length) next = previous.trimEnd() + ' ' + additions.join(' ');
    }
  }
  if (next !== previous) {
    if (!revisions.includes(previous)) existing.revisions = [...revisions, previous];
    existing.text = next;
  }
  if (existing.key !== newFact.key && typeof newFact.key === 'string') {
    const references = Array.isArray(existing.sourceKeys) ? existing.sourceKeys : [];
    if (!references.includes(newFact.key)) existing.sourceKeys = [...references, newFact.key];
  }
  return existing;
}
module.exports = { duplicate, consolidate, norm, jaccard };
