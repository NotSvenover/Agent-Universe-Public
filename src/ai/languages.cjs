// Roles are lightweight specializations. No model is started by the registry.
const frameworks = require('./frameworks.cjs');
const catalog = require('./language-catalog.cjs');
const names = new Map(Object.keys(catalog).map((n) => [n.toLowerCase(), n]));
const aliases = {
  js: 'JavaScript',
  jsx: 'JavaScript',
  ts: 'TypeScript',
  tsx: 'TypeScript',
  py: 'Python',
  cpp: 'C++',
  cs: 'C#',
  csharp: 'C#',
  'c sharp': 'C#',
  golang: 'Go',
  rs: 'Rust',
  rb: 'Ruby',
  kt: 'Kotlin',
  bash: 'Shell',
  sh: 'Shell',
  ps1: 'PowerShell',
  gd: 'GDScript',
  htm: 'HTML',
};
const ext = new Map();
for (const [language, extensions] of Object.entries(catalog)) {
  for (const e of extensions) {
    const k = e.toLowerCase();
    ext.set(k, ext.has(k) ? null : language);
  }
}
for (const [e, n] of Object.entries({
  ...aliases,
  js: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  css: 'CSS',
  c: 'C',
  sql: 'SQL',
  html: 'HTML',
  lua: 'Lua',
  luau: 'Luau',
  xml: 'XML',
  java: 'Java',
  r: 'R',
  go: 'Go',
  php: 'PHP',
  json: 'JSON',
  swift: 'Swift',
}))
  ext.set(e, n);
for (const tld of 'com org edu io net nl gov dev app me co tv info ai md txt so zip ru de fr it pl uk shopp'.split(
  ' ',
))
  ext.delete(tld);
const role = (n) => (n === 'Shell' ? 'Bash' : n) + ' Developer';
const common =
  'JavaScript TypeScript HTML CSS PHP Java Python SQL Kotlin Lua Luau GDScript Ruby Perl PowerShell Bash Scala Haskell Fortran COBOL Julia MATLAB Solidity Elixir Erlang GraphQL SQLite Sass SCSS GLSL HLSL JSON XML SVG YAML TOML C++ C# F# Golang CSharp'.split(
    ' ',
  );
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pattern = (words) =>
  new RegExp(
    '(?<![\\w+#])(' +
      words
        .sort((a, b) => b.length - a.length)
        .map(escape)
        .join('|') +
      ')(?![\\w+#])',
    'gi',
  );
const frequent = pattern(common);
const rare = pattern([...names.keys()]);
const canonical = (s) =>
  Object.hasOwn(aliases, s.toLowerCase()) ? aliases[s.toLowerCase()] : names.get(s.toLowerCase());
function detect(raw, strict = false) {
  const text = String(raw || '')
      .slice(0, 2000)
      .replace(/https?:\/\/\S+/gi, ' '),
    result = new Set();
  if (!text.trim()) return [];
  if (Object.hasOwn(catalog, text.trim())) return [role(text.trim())];
  const add = (n) => {
    if (n && Object.hasOwn(catalog, n)) result.add(role(n));
  };
  for (const m of text.matchAll(/(?:^```|\bCODE:)([\w+#-]+)/gim)) add(canonical(m[1]));
  for (const m of text.matchAll(/\b[\w-]+\.([a-z0-9#+]+)(?=$|[\s,;:)'"`/])/gi))
    add(ext.get(m[1].toLowerCase()));

  for (const m of text.matchAll(frequent)) add(canonical(m[1]));
  const coding =
    /\b(?:in|using|met|voor|naar|van)\s+(?:Rust|Go|Swift|Dart|C|R)\b/.test(text) ||
    /\b(code|script|programming|developer|syntax|compiler|programmeertaal|programmeer|functie|function|schrijf|implementeer|debug|language|programmeren|package|struct|class|types|library|closures|variabelen)\b/i.test(
      text,
    );
  if (coding || strict) {
    for (const m of text.matchAll(rare)) {
      const n = canonical(m[1]);
      if (!n || common.includes(n) || (!coding && !strict)) continue;
      const tail = text.slice(m.index + m[1].length);
      const before = text.slice(0, m.index);
      if (
        text.trim() === m[1] ||
        (/\b(?:in|taal|language|using|met|voor|naar|with|van)\s+$/i.test(before) && m[1] === n) ||
        /^\s*(?:\(?(?:programming language|programming|developer|programmeertaal|code|syntax|compiler|script|tutorial|functions?|classes|packages?|library|structs?|ownership|generics)\b)/i.test(
          tail,
        )
      )
        add(n);
    }
  }
  if (/\b(?:node\.js|javascript|document\.querySelector|npm install)\b/i.test(text))
    add('JavaScript');
  if (/\b(?:game:GetService|RemoteEvent|Roblox scripting|Roblox Studio script)\b/i.test(text))
    add('Luau');
  if (/\b(?:mysql|sqlite|postgresql|select .+ from)\b/i.test(text)) add('SQL');
  if (/\b(?:pandas|numpy|scipy|matplotlib|django)\b/i.test(text)) add('Python');
  if (/\b(?:c sharp|dotnet)\b/i.test(text)) add('C#');
  return [...result];
}
const cache = new Map();
function languages(source = {}, text = '') {
  const head = [source.title, source.term === source.title ? '' : source.term, source.topic]
    .filter(Boolean)
    .join(' ');
  const sample = String(text || '').slice(0, 1500);
  const key = JSON.stringify([source.title, source.term, head, sample, source.url, source.area]);
  if (cache.has(key)) return cache.get(key);
  const framework = frameworks.owner(source, text);
  const found = framework ? [framework] : detect(source.title || '', true);
  if (!found.length && source.term) found.push(...detect(source.term, true));
  if (!found.length) found.push(...detect(head, true));
  if (!found.length) found.push(...detect(sample));
  if (!found.length && source.url) found.push(...detect(String(source.url).replace(/[-_/]/g, ' ')));
  if (!found.length && source.area) found.push(...detect(source.area, true));
  if (cache.size >= 6000) cache.clear();
  cache.set(key, found);
  return found;
}
const checks = {
  JavaScript: 'async, promises en foutafhandeling',
  TypeScript: 'type narrowing, generics en runtimevalidatie',
  Python: 'iteratie, uitzonderingen en pytest',
  Luau: 'type-inferentie, generics, tabellen, modules en prestaties in de gekozen runtime',
  Lua: 'tabellen, scopes en de Lua-versie',
  SQL: 'queryplan, transacties en parameters',
  'C++': 'RAII, lifetimes en eigenaarschap',
  C: 'geheugenbeheer en buffergrenzen',
  'C#': '.NET, nullability en async',
  Rust: 'ownership, borrowing en Result',
  Go: 'goroutines, context en foutafhandeling',
  HTML: 'semantiek en toegankelijkheid',
  CSS: 'cascade, layout en schermformaten',
  Java: 'JVM, types en exceptions',
  Swift: 'optionals en concurrency',
  Kotlin: 'null safety en coroutines',
  Dart: 'null safety en Futures',
  Bash: 'quoting en exitcodes',
  PHP: 'validatie en escaping',
  R: 'vectorisatie en ontbrekende waarden',
};
function robloxContext(task, studio = false) {
  if (studio) return true;
  const text = String(task || '');
  if (/\b(?:zonder|buiten|geen|outside|without|non[- ]|los van)\s*Roblox\b/i.test(text))
    return false;
  return /\b(?:roblox(?:studio)?|serverscriptservice|replicatedstorage|remoteevents?|game:GetService)\b/i.test(
    text,
  );
}
function duty(id, roblox = false) {
  if (frameworks.profiles.has(id)) return frameworks.duty(id);
  const language = id.replace(/ Developer$/, '');
  return (
    'Controleer voor ' +
    language +
    ' de gebruikte versie, ' +
    (Object.hasOwn(checks, language)
      ? checks[language]
      : 'idiomatische syntax, typen en bibliotheken') +
    (language === 'Luau' && roblox
      ? '. Controleer ook Roblox-services, replicatie en servervalidatie'
      : '') +
    '. Geef bij een bouwopdracht een concrete wijziging en passende test.'
  );
}
function assign(source, text, fallback) {
  const roles = languages(source, text);
  return roles[0] || fallback;
}
function team(task, studio = false) {
  const stack = frameworks.find(task, true);
  const explicit = detect(task, true);
  if (
    stack.length &&
    !/\b(?:JavaScript|NodeJS|JSX)\b|\b[\w-]+\.(?:mjs|cjs)\b/i.test(task) &&
    stack.some((n) => frameworks.profiles.get(n).language === 'TypeScript') &&
    !/\b(?!next|nuxt|blitz|vue|vike)[\w-]+\.js\b/i.test(task)
  ) {
    const index = explicit.indexOf('JavaScript Developer');
    if (index >= 0) explicit.splice(index, 1);
  }
  const related = stack
    .map((id) => frameworks.profiles.get(id).language)
    .filter(Boolean)
    .map(role);
  const roles = [...new Set([...stack, ...explicit, ...(explicit.length ? [] : related)])];
  const roblox = robloxContext(task, studio);
  if (studio)
    return [
      ['Luau Developer', duty('Luau Developer', true)],
      ...roles
        .filter((n) => n !== 'Luau Developer')
        .slice(0, 3)
        .map((n) => [n, duty(n)]),
    ];
  return roles.slice(0, 4).map((n) => [n, duty(n, roblox)]);
}
module.exports = { robloxContext, checks, languages, detect, duty, role, assign, team };
