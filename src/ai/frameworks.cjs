const groups = require('./framework-catalog.cjs');
const profiles = new Map(),
  aliases = new Map();
for (const { area, language, checks, items } of groups) {
  for (const item of items) {
    const [name, ...other] = item.split('=');
    const id = name + ' Developer';
    profiles.set(id, { name, area, language, checks, other });
    for (const key of [name, ...other]) aliases.set(key.toLowerCase(), id);
  }
}
// Generic words need a technical cue. Exact profile requests are handled separately.
const guarded = new Set(
  'express spring unity unreal react flutter bootstrap rails lit fresh analog marko remix astro gatsby quasar recoil turbo stimulus polymer expo tornado pyramid bottle quart celery prefect sinatra gin yew flask angular pandas jest vite fastify hibernate prisma drizzle godot numpy streamlit phaser pygame jquery dapper electron slint prettier sequelize firebase stencil loopback oak a-frame orleans'.split(
    ' ',
  ),
);
const strictNames = new Set(['stencil', 'loopback', 'oak', 'fresh', 'turbo', 'a-frame']);
const rx = new RegExp(
  '(?<![\\p{L}\\p{N}_])(' +
    [...aliases.keys()]
      .sort((a, b) => b.length - a.length)
      .map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|') +
    ')(?![\\p{L}\\p{N}_])',
  'giu',
);
const context =
  /\b(?:framework|library|package|code|sdk|game|games|spel|gameobject|monobehaviour|gameplay|engine|prefab|component\w*|hooks?|frontend|backend|server|app|apps|website|webapp|api|programmeren|cli|css|html|js|typescript|javascript|ts|rust|python|java|ruby|dart|php|npm|pip|import|require|router|middleware|plugin|runtime|developer|tutorial|docs|install|syntax|config|module\w*|build|rendering|widgets?|routing|templates?|test\w*|library|csharp|django|expressjs|nodejs|useState|useEffect)\b|C#|\.tsx?\b/i;
const hints = [
  [/\b(?:ngOnInit|ngFor|ngIf|angular\.json|angular\.dev|angular\.io)\b/i, 'Angular'],
  [/\b(?:useState|useEffect|createRoot)\s*\(/, 'React'],
  [/\b(?:next\.config\.[cm]?[jt]s|next\/navigation)\b/, 'Next.js'],
  [/\b(?:MonoBehaviour|UnityEngine)\b/, 'Unity'],
  [/\b(?:UCLASS|UFUNCTION|\.uproject)\b/, 'Unreal Engine'],
  [/\b(?:extends Node2D|project\.godot)\b/, 'Godot'],
  [/\b(?:v-model|v-bind|v-for)\b/, 'Vue'],
];
function find(raw, explicit = false) {
  const text = String(raw || '')
    .slice(0, 2400)
    .trim();
  if (!text) return [];
  const exact = aliases.get(text.toLowerCase());
  if (exact && (explicit || profiles.get(exact).name === text)) return [exact];
  const result = new Set();
  for (const m of text.matchAll(rx)) {
    const key = m[0].toLowerCase(),
      id = aliases.get(key);
    const before = text.slice(Math.max(0, m.index - 70), m.index),
      after = text.slice(m.index + m[0].length, m.index + m[0].length + 70);
    if (/(?:https?:\/\/|www\.)[^/\s]*$/i.test(before) && !key.includes('.')) continue;
    if (
      key === 'recoil' &&
      !/\b(?:react|recoiljs|recoilroot|useRecoilState|npm|recoil library)\b/i.test(text)
    )
      continue;
    if (
      key === 'spring' &&
      !/\b(?:java|kotlin|jvm|maven|gradle|springframework|springboot)\b/i.test(text)
    )
      continue;
    if (guarded.has(key)) {
      const technical =
        /\b(?:framework|import|require|npm|package|from|developer|library|pip|install|deno)\b/i.test(
          before + ' ' + after,
        );
      const usage =
        /\b(?:in|met|voor|using|with|naar|via|over|gebruik|learn|leer|use|van)\s+$/i.test(before);
      const suffix =
        /^(?:[./-](?:js|dev|ts)|\s+(?:\d+|app|framework|component\w*|engine|hooks?|router|native|project|developer|library|api|game|css)\b)/i.test(
          after,
        );
      const named =
        explicit &&
        m[0] === profiles.get(id).name &&
        !strictNames.has(key) &&
        /(?:\ben\b|\band\b|\bvs\b|,|vergelijk|compare)/i.test(text);
      if (strictNames.has(key) && !technical && !explicit) continue;
      if (
        !technical &&
        !usage &&
        !suffix &&
        !named &&
        (m[0] === key || !context.test(before + ' ' + after))
      )
        continue;
    }
    result.add(id);
  }
  if (!result.size)
    for (const [re, name] of hints) if (re.test(text)) result.add(name + ' Developer');
  return [...result];
}
const hosts = [
  [/^raw\.githubusercontent\.com\/jestjs\/jest\//i, 'Jest'],
  [
    /(?:^|\.)reactnative\.dev$|^raw\.githubusercontent\.com\/facebook\/react-native(?:-website)?\//i,
    'React Native',
  ],
  [/^(?:www\.)?angular\.(?:dev|io)$/i, 'Angular'],
  [/^(?:www\.)?react\.dev$/i, 'React'],
  [/^(?:www\.)?nodejs\.org$|^raw\.githubusercontent\.com\/nodejs\/node\//i, 'Node.js'],
  [/^raw\.githubusercontent\.com\/microsoft\/playwright\/|^playwright\.dev$/i, 'Playwright'],
  [
    /^(?:docs\.)?godotengine\.org$|^raw\.githubusercontent\.com\/godotengine\/godot-docs\//i,
    'Godot',
  ],
  [/^(?:docs\.)?unity3d\.com$/i, 'Unity'],
  [/^dev\.epicgames\.com\/documentation\/.*unreal-engine/i, 'Unreal Engine'],
];
function origin(raw) {
  if (!raw) return;
  try {
    const u = new URL(raw);
    for (const [re, name] of hosts)
      if (re.test(u.hostname) || re.test(u.hostname + u.pathname)) return name + ' Developer';
  } catch {}
}
const cache = new Map();
function owner(source = {}, text = '') {
  const values = [
    source.title,
    source.term,
    source.topic,
    source.url || source.link,
    source.area,
    String(text || '').slice(0, 1500),
  ];
  const key = JSON.stringify(values);
  if (cache.size >= 6000) cache.clear();
  if (cache.has(key)) return cache.get(key);
  const url = String(values[3] || '');
  const wiki = /^https?:\/\/[\w.-]+\.wikipedia\.org\//i.test(url);
  const reference =
    /^https?:\/\/raw\.githubusercontent\.com\/(?:python\/cpython|mdn\/content)\//i.test(url);
  const title = String(values[0] || values[5].split(' — ')[0]).trim();
  if (
    wiki &&
    !aliases.has(title.toLowerCase()) &&
    !/(?:software|programm|framework|bibliotheek|library|developer|engine|webapplicatie|computer science|computing|sdk|toolkit|pakket|platform|open.source|javascript|python|toolchain|compiler)/i.test(
      values[5].slice(0, 320),
    )
  ) {
    cache.set(key, undefined);
    return;
  }
  let result = origin(url);
  for (const v of result
    ? []
    : reference
      ? [title]
      : [values[0], values[1], values[2], values[4], values[5]]) {
    if (!v) continue;
    const matches = find(v, false).filter(
      (id) => id !== 'Fresh Developer' || /deno|freshjs|fresh framework/i.test(v),
    );
    if (matches.length) {
      result = matches[0];
      break;
    }
    if (v === values[0] && /^(?:PHP|Python|WebGL|JavaScript|HTML|CSS|SQL|Luau|C\+\+)\b/i.test(v))
      break;
  }
  cache.set(key, result);
  return result;
}
const specific = {
  Angular: 'componenten, dependency injection, change detection en templates',
  React: 'hooks, effectafhankelijkheden en componentstatus',
  'React Native': 'native modules, lijstprestaties en platformverschillen',
  Vue: 'reactiviteit, composables en templates',
  'Next.js': 'router, server- en clientcomponenten en caching',
  Laravel: 'routes, middleware, Eloquent en migraties',
  Django: 'views, ORM, formulieren en migraties',
  Flutter: 'widgetboom, state en layoutbeperkingen',
  Unity: 'MonoBehaviour, prefabs, frames en physics',
  'Unreal Engine': 'Blueprints, Actors en gameplaycyclus',
  Godot: 'nodes, scènes, signalen en de gebruikte scripttaal',
};
function duty(id) {
  const profile = profiles.get(id);
  if (!profile) return '';
  return (
    'Controleer voor ' +
    profile.name +
    ' de projectversie, ' +
    (specific[profile.name] || profile.checks) +
    '. Volg de bestaande projecttaal. Geef bij wijzigingen een passende test.'
  );
}
module.exports = { profiles, find, owner, duty, specific };
