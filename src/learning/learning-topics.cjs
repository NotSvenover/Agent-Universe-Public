// Keep a typed focus local while matching public documentation indexes. Only
// a general topic with no technical matches is sent to Wikipedia search.
const { createHash } = require('node:crypto');
const { scrub } = require('../core/vault.cjs');
const hash = (s) => createHash('sha256').update(s).digest('hex');
const guides = require('./guides.cjs');
const raw = 'https://raw.githubusercontent.com/';
const indexes = {
  Roblox: [
    'https://api.github.com/repos/Roblox/creator-docs/git/trees/main?recursive=1',
    raw + 'Roblox/creator-docs/main/content/en-us/',
  ],
  Websites: [
    'https://developer.mozilla.org/en-US/search-index.json',
    raw + 'mdn/content/main/files/en-us/web/',
  ],
  Apps: [
    'https://api.github.com/repos/react/react-native-website/git/trees/main?recursive=1',
    raw + 'facebook/react-native-website/main/docs/',
  ],
};
const normalize = (s) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\d]+/gu, ' ')
    .trim();
function parse(s = '') {
  if (
    typeof s !== 'string' ||
    s.length > 240 ||
    scrub(s) !== s ||
    /[@:\/\\<>?=\x00-\x08\x0b-\x1f]|\d{8,}|[A-Za-z0-9_-]{32,}|\b(password|wachtwoord|sleutel|api[ -]?key|secret|bearer)\b/i.test(
      s,
    )
  )
    throw Error('Gebruik korte openbare onderwerpen zonder privégegevens, links of sleutels.');
  const terms = new Map();
  for (const piece of s.split(/[,;\n]+/)) {
    const term = piece.trim().replace(/\s+/g, ' ');
    if (!term) continue;
    const key = normalize(term);
    if (term.length > 70 || key.length < 2) throw Error('Gebruik 2 tot 70 tekens per onderwerp.');
    terms.set(key, term);
  }
  if (terms.size > 6) throw Error('Kies maximaal zes onderwerpen per ronde.');
  return [...terms.values()];
}
const aliases = new Map();
for (const phrase of [
  'coding programmeren programmeer programmering programming coderen code coden scripting scripten script scripts',
  'variable variables variabele variabelen',
  'function functions functie functies',
  'loop loops lussen',
  'event events gebeurtenis gebeurtenissen',
  'table tables tabellen',
  'website websites site sites web mdn',
  'app apps applicatie applicaties',
  'game games spel spellen',
  'css stijlen styling stijl vormgeving opmaak',
  'grid rasterindeling raster',
  'animation animations animatie animaties animeren animated tween tweenservice webanimaties',
  'layout indeling lay-out',
  'design ontwerp ontwerpen',
  'performance optimalisatie snelheid prestaties optimaliseren',
  'local lokaal lokale',
  'pathfinding pathfindingservice route routes padzoeken navigatie',
  'datastore datastores datastoreservice spelgegevens spelersgegevens voortgang',
  'save opslaan bewaren opslag',
  'remoteevent remoteevents serverbericht',
  'player players speler spelers',
  'character personage humanoid',
  'inventory inventaris rugzak backpack',
  'leaderboard leaderboards leaderstats ranglijst scorebord',
  'npc npcs',
  'physics fysica natuurkunde',
  'sound geluid audio',
  'accessibility toegankelijkheid toegankelijk',
  'camera camera3d camerasturing',
  'interface gui ui gebruikersinterface',
  'font fonts lettertypes lettertypen lettertype typografie typography',
  'reactnative',
  'animation appanimaties',
  'button buttons knoppen knop pressable aanraakknop',
  'list lijst lijsten flatlist',
  'color kleuren kleur colors',
  'scroll scrollen scrollview',
  'captions ondertiteling ondertitels webvtt subtitles',
  'memory geheugen geheugengebruik geheugenverbruik',
  'test tests testen',
  'image afbeeldingen afbeelding images',
  'database databases sqlite sqlite3',
  'cache caching hergebruiken',
  'parallel gelijktijdige concurrency concurrent worker',
]) {
  const words = phrase.split(' ');
  for (const w of words) aliases.set(w, words[0]);
}
const omit = new Set(
  'de het een voor van om en of naar aan in met hoe ik maak maken gebruik gebruiken beter betere leren verbeteren werking werkt op over the how to and for api bij wat weet je meer waarom vertel graag kan wil mijn is dat heeft hebben'.split(
    ' ',
  ),
);
function tokens(text) {
  text = text.replace(/react[ -]native/gi, 'reactnative');
  const plain = normalize(text);
  const split = normalize(text.replace(/([a-z])([A-Z])/g, '$1 $2'));
  return [
    ...new Set(
      (plain + ' ' + split)
        .split(' ')
        .filter((x) => x.length > 1 && !omit.has(x))
        .map((x) => aliases.get(x) || x),
    ),
  ];
}
function generalLuau(text) {
  return /\bluau\b/i.test(text) && !require('../ai/languages.cjs').robloxContext(text);
}
function group(focus) {
  if (generalLuau(focus)) return '';
  if (/\broblox\b/i.test(focus)) return 'Roblox';
  if (/\b(?:websites?|sites?|web|css|html|javascript|mdn)\b/i.test(focus)) return 'Websites';
  if (/\b(?:apps?|react[ -]native)\b/i.test(focus)) return 'Apps';
  if (/\b(?:godot|games?)\b/i.test(focus)) return 'Games';
  if (/\bnode(?:\.js|js)?\b/i.test(focus)) return 'Systeem';
  if (/\bpython\b/i.test(focus)) return 'Geheugen';
  return '';
}
// A domain and a separately requested general programming track should alternate.
// Keep the original phrases for display and never issue a Wikipedia query for either.
function subjects(text) {
  const parts = text.split(/\s+(?:en|plus|and|&)\s+/i);
  if (parts.length < 2) return [text];
  const result = [parts.shift()];
  for (const part of parts) {
    const previous = result.at(-1);
    if (
      group(previous) &&
      (group(part) || (tokens(part).includes('coding') && /\b(?:algemeen|general)\b/i.test(part)))
    )
      result.push(part);
    else result[result.length - 1] += ' en ' + part;
  }
  return result.length > 1 ? result : [text];
}
// Lesson titles such as "Variables" only carry their subject in the trusted
// documentation path. Rank introductory material before low-level references.
function codingScore(doc, area) {
  const url = doc.url || '';
  if (doc.area === 'Roblox' && area === 'Roblox') {
    if (/\/tutorials\/(?:fundamentals\/coding-\d+|curriculums\/coding)\//.test(url)) return 12;
    if (/\/(?:luau|scripting)\//.test(url)) return 10;
    if (/\/(?:education|tutorials)\/.*(?:scripts?|code|coding|programming)/i.test(url)) return 8;
    if (!doc.extra) return 4;
  }
  if (doc.area === 'Websites') {
    if (/\/javascript\/guide\//i.test(url)) return 12;
    if (/\/learn(?:_web_development)?\/.*(?:scripting|javascript)/i.test(url)) return 10;
    if (/\/javascript\/reference\/(?:functions|statements|operators)\//i.test(url)) return 6;
  }
  if (['Geheugen', 'Systeem'].includes(doc.area) || (area && !doc.extra)) return 4;
  return 0;
}
function rank(focus, docs) {
  const area = group(focus);
  const words = tokens(focus),
    coding = words.includes('coding');
  const query = words.filter(
    (w) =>
      (!coding ||
        ![
          'coding',
          'algemeen',
          'algemene',
          'general',
          'schrijven',
          'leert',
          'learn',
          'basis',
          'beginners',
          'beginner',
          'studio',
        ].includes(w)) &&
      (!area ||
        ![
          'roblox',
          'website',
          'app',
          'game',
          'reactnative',
          'godot',
          'python',
          'node',
          'nodejs',
          'js',
        ].includes(w)),
  );
  const matches = [];
  for (const s of docs) {
    if (area && s.area !== area) continue;
    if (coding && !query.length) {
      const score = codingScore(s, area);
      if (score) matches.push({ s, score });
      continue;
    }
    const name = tokens(s.title + ' ' + s.term);
    const exact = normalize(s.title) === normalize(focus) || normalize(s.term) === normalize(focus);
    const hits = query.filter((w) =>
      name.some((n) => n === w || (w.length >= 5 && (n.startsWith(w) || n.endsWith(w)))),
    );
    const special = query.filter(
      (w) => !['css', 'design', 'save', 'local', 'react', 'html', 'javascript'].includes(w),
    );
    if (
      !exact &&
      ((query.length && !hits.length) ||
        (!query.length && !area) ||
        (special.length && !special.some((w) => hits.includes(w))))
    )
      continue;
    if (!exact && query.length > 2 && hits.length < Math.ceil(query.length / 2)) continue;
    matches.push({
      s,
      score: (exact ? 100 : 0) + 10 * hits.length + Number(!s.extra) * 3 - name.length * 0.05,
    });
  }
  return matches.sort((a, b) => b.score - a.score).map((x) => x.s);
}
const cachedIndexes = new Map();
async function request(url, signal) {
  const index = Object.values(indexes).some(([address]) => address === url);
  if (index && cachedIndexes.get(url)?.until > Date.now()) return cachedIndexes.get(url).value;
  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'AgentUniverseResearch/0.4 (+https://github.com/NotSvenover/Agent-Universe-Public)',
    },
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(8500)]),
  });
  if (!res.ok || !res.body) throw Error('Bron niet bereikbaar');
  const blocks = [];
  let size = 0;
  for await (const b of res.body) {
    size += b.length;
    if (size > 5500000) throw Error('Bron te groot');
    blocks.push(b);
  }
  const value = JSON.parse(Buffer.concat(blocks).toString('utf8'));
  if (index) cachedIndexes.set(url, { value, until: Date.now() + 1800000 });
  return value;
}
function source(area, url, title) {
  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 124 ||
    /[<>\x00-\x1f]/.test(title) ||
    scrub(title) !== title
  )
    return null;
  if (typeof url !== 'string' || url.length > 500 || /\\|\/\.\.?\/|[?#\s]/.test(url)) return null;
  const spec = Object.hasOwn(technical, area) ? technical[area] : null;
  const trusted = spec ? raw + spec[0] + '/' + spec[1] + '/' + spec[2] : indexes[area]?.[1];
  const wiki =
    area === 'Wikipedia' && /^https:\/\/(nl|en)\.wikipedia\.org\/wiki\/[^/<>]+$/.test(url);
  if (
    !wiki &&
    !guides.trusted(area, url) &&
    ((!spec && !Object.hasOwn(indexes, area)) ||
      !trusted ||
      !url.startsWith(trusted) ||
      !/^[-a-zA-Z0-9./_]+\.(?:md|yaml)$/.test(url.slice(trusted.length)))
  )
    return null;
  return { area, url, title, term: title, key: hash(url), extra: true };
}
function valid(page, key) {
  const item = source(page?.area, page?.url, page?.title);
  return item && item.key === key;
}
function convert(area, data) {
  const pages = [],
    base = indexes[area][1];
  if (area === 'Websites') {
    for (const entry of data) {
      if (!entry.url?.startsWith('/en-US/docs/Web/')) continue;
      const slug = entry.url.slice('/en-US/docs/Web/'.length).toLowerCase();
      const doc = source(area, base + slug + '/index.md', entry.title);
      if (doc) pages.push(doc);
    }
  } else {
    const path = area === 'Roblox' ? 'content/en-us/' : 'docs/';
    for (const entry of data.tree || []) {
      if (
        entry.type !== 'blob' ||
        !entry.path?.startsWith(path) ||
        !/\.(?:md|yaml)$/.test(entry.path)
      )
        continue;
      const file = entry.path.slice(path.length);
      const title = file
        .replace(/\/index\.md$/, '')
        .split('/')
        .pop()
        .replace(/\.(?:md|yaml)$/, '')
        .replace(/[-_]/g, ' ');
      const doc = source(area, base + file, title);
      if (doc) pages.push(doc);
    }
  }
  return pages;
}
async function wiki(topic, signal, get, more = false) {
  const all = [];
  for (const lang of ['nl', 'en']) {
    const base = 'https://' + lang + '.wikipedia.org';
    const result = await get(
      base +
        '/w/rest.php/v1/search/page?q=' +
        encodeURIComponent(topic) +
        (more ? '&limit=20' : '&limit=5'),
      signal,
    ).catch(() => null);
    signal.throwIfAborted();
    const records = (result?.pages || [])
      .filter((p) => typeof p.key === 'string' && !p.key.includes(':'))
      .map((p) => source('Wikipedia', base + '/wiki/' + encodeURIComponent(p.key), p.title))
      .filter(Boolean);
    const keep = rank(topic, records);
    if (more) all.push(...records);
    else if (keep.length) return keep.slice(0, 1);
  }
  return all;
}
// Extend general learning from the same public indexes as a focused round. Prefer
// guides and examples over low-level reference entries, then alternate domains.
async function expand(catalog, seen, signal, get = request) {
  const known = new Set([...catalog.map((s) => s.key), ...seen]),
    failed = [];
  const lists = await Promise.all(
    Object.keys(indexes).map(async (area) => {
      let pages;
      try {
        pages = convert(area, await get(indexes[area][0], signal));
      } catch {
        failed.push(area);
        return [];
      }
      const grade = (s) => {
        if (
          /\/(?:tutorials|guides|learn|scripting|ui|performance-optimization|design|studio|players|input|education|animation)\//i.test(
            s.url,
          )
        )
          return 0;
        if (
          /accessib|animation|navigation|layout|performance|storage|testing|image|cache|control|font|component|gesture|loading|grid|flexbox|render/i.test(
            s.title,
          )
        )
          return 1;
        return 2;
      };
      return pages
        .filter(
          (s) =>
            !known.has(s.key) &&
            !/(?:^|\b)(?:deprecated|changelog|release notes|obsolete|glossary|readme)(?:\b|$)/i.test(
              s.title,
            ),
        )
        .sort((a, b) => grade(a) - grade(b) || a.key.localeCompare(b.key));
    }),
  );
  signal.throwIfAborted();
  const queue = [];
  for (let i = 0; i < Math.max(...lists.map((l) => l.length)) && queue.length < 2400; i++) {
    for (const list of lists) {
      const item = list[i];
      if (!item || known.has(item.key)) continue;
      known.add(item.key);
      queue.push(item);
    }
  }
  return { queue, failed };
}
// Do not treat a synonym such as "runner" as a standalone user request.
function softwareTopic(term) {
  return (
    !!group(term) ||
    tokens(term).includes('coding') ||
    /\b(?:code|software|programming|developer|debugging|testing|ai|llm|automation|architecture|multi.agent|token optimization|context management|model routing|parallel task|regression prevention|root cause analysis)\b/i.test(
      term,
    )
  );
}
function suitable(term, doc) {
  if (generalLuau(term) && /^Roblox\b/i.test(doc.area)) return false;
  const title = normalize(doc.title);
  const exact = normalize(term);
  if (title === exact) return true;
  const words = tokens(term);
  const hits = new Set(tokens(doc.title + ' ' + doc.term));
  if (doc.area === 'Wikipedia') {
    if (!softwareTopic(term)) return (' ' + title + ' ').includes(' ' + exact + ' ');
    return (
      words.length > 1 &&
      words.every((w) => hits.has(w)) &&
      /\b(software|computing|debugging|programming|intelligence|testing|algorithm|programmeer|agent|agents|automation)\b/.test(
        title,
      )
    );
  }
  if (
    group(term) ||
    !softwareTopic(term) ||
    words.length <= 1 ||
    (words.includes('coding') && codingScore(doc, '') > 0)
  )
    return true;
  return words.filter((w) => hits.has(w)).length >= 2;
}
async function plan(terms, catalog, signal, get = request, recent = new Set()) {
  const video=require('./video-guides.cjs').select(terms,source,recent);
  if(video){
    const rest=video.remaining.length?await plan(video.remaining,catalog,signal,get,recent):{queue:[],total:0,missing:[],failed:[]};
    return {...rest,queue:[...video.queue,...rest.queue],total:video.total+rest.total};
  }
  terms = [...new Set(terms.flatMap(subjects))];
  const areas = new Set();
  for (const text of terms) {
    if (generalLuau(text)) continue;
    const area = group(text);
    if (area && indexes[area]) areas.add(area);
    else if (!area && tokens(text).includes('coding')) areas.add('Websites');
    else if (!area) for (const key of Object.keys(indexes)) areas.add(key);
  }
  const failed = [];
  const extra = await Promise.all(
    [...areas].map(async (area) => {
      try {
        return convert(area, await get(indexes[area][0], signal));
      } catch {
        failed.push(area);
        return [];
      }
    }),
  );
  signal.throwIfAborted();
  const docs = [...catalog],
    ids = new Set(catalog.map((s) => s.key));
  for (const item of [...extra.flat(), ...guides.discover(terms,new Set(),source)])
    if (!ids.has(item.key)) {
      ids.add(item.key);
      docs.push(item);
    }
  const matches = new Set(),
    picks = [],
    missing = [];
  // Search independent topics concurrently. Merge in input order for fair rotation.
  const batches = await require("../ai/chapter-checks.cjs").pairs(terms, async term => {
    const exactGuides=docs.filter(d=>guides.trusted(d.area,d.url)&&normalize(d.area)===normalize(term));
    let items = [...new Set([...exactGuides,...rank(term, docs).filter((d) => suitable(term, d))])];
    if (!items.length && !group(term) && !tokens(term).includes('coding'))
      items = (await wiki(term, signal, get)).filter((d) => suitable(term, d));
    return {term,items};
  },signal);
  for(const {term,items} of batches) {
    if (!items.length) missing.push(term);
    // Alternate new sources even when one topic has many more recent hits.
    picks.push(items.filter((doc) => !recent.has(doc.key)));
    for (const doc of items) matches.add(doc.key);
  }
  const queue = [],
    used = new Set();
  // Keep matching beyond the first page until the round runs out of time or sources.
  for (let i = 0; picks.some((a) => a.length > i); i++)
    for (const list of picks) {
      const doc = list[i];
      if (doc && !used.has(doc.key)) {
        queue.push(doc);
        used.add(doc.key);
      }
    }
  return { queue, missing, failed, total: matches.size };
}
async function article(src, signal) {
  if (!valid(src, src.key) || src.area !== 'Wikipedia') throw Error('Onbekende bron');
  const page = await request(src.url.replace('/wiki/', '/api/rest_v1/page/summary/'), signal);
  return page.type === 'standard' ? page.extract || '' : '';
}
const technical = {
  Playwright: ['microsoft/playwright', 'main', 'docs/src/'],
  'VS Code': ['microsoft/vscode-docs', 'main', 'docs/'],
  'Node.js': ['nodejs/node', 'main', 'doc/api/'],
  Jest: ['jestjs/jest', 'main', 'docs/'],
  'Agents SDK': ['openai/openai-agents-python', 'main', 'docs/'],
  'GitHub Actions': ['github/docs', 'main', 'content/actions/'],
};
const mirrors = new Map();
async function library(area, signal, get) {
  const [repo, branch, folder] = technical[area];
  const hit = mirrors.get(area);
  if (get === request && hit?.until > Date.now()) return hit.pages;
  let pages = [];
  try {
    const result = await get(
      'https://api.github.com/repos/' + repo + '/git/trees/' + branch + '?recursive=1',
      signal,
    );
    for (const entry of result.tree || []) {
      if (entry.type !== 'blob' || !entry.path.startsWith(folder) || !entry.path.endsWith('.md'))
        continue;
      const slug = entry.path.slice(folder.length);
      if (/^(?:[a-z]{2}\/|zh-|_)/.test(slug) || /changelog|release-notes|deprecated/.test(slug))
        continue;
      const title = slug
        .slice(0, -3)
        .replace(/[-_/]+/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2');
      const page = source(area, raw + repo + '/' + branch + '/' + entry.path, title);
      if (page) pages.push(page);
    }
  } catch {
    signal.throwIfAborted();
  }
  if (get === request)
    mirrors.set(area, { pages, until: Date.now() + (pages.length ? 1800000 : 300000) });
  return pages;
}
const alternatives = [
  [
    /debug|diagnos|root cause|foutopsporing/i,
    [
      'debugging',
      'debug',
      'trace',
      'tracing',
      'diagnostics',
      'logging',
      'breakpoints',
      'error handling',
      'troubleshooting',
      'stack trace',
      'profiling',
      'inspector',
    ],
  ],
  [
    /test|regress|verification|verificatie/i,
    [
      'testing',
      'test',
      'assertions',
      'assert',
      'mocking',
      'unit testing',
      'snapshot testing',
      'test runner',
      'fixtures',
      'coverage',
      'continuous integration',
      'retries',
      'isolation',
      'integration testing',
      'end to end testing',
    ],
  ],
  [
    /agent|self.correct|zelfcorrect/i,
    [
      'agents',
      'guardrails',
      'handoffs',
      'tools',
      'runner',
      'orchestration',
      'evaluations',
      'multi agent',
      'results',
      'context management',
      'agent loop',
      'model settings',
    ],
  ],
  [
    /parallel|concurren|performance|optimalis/i,
    [
      'worker threads',
      'concurrency',
      'parallelism',
      'profiling',
      'caching',
      'performance',
      'benchmarking',
      'async',
    ],
  ],
];
async function follow(terms, catalog, signal, recent, turn, get = request) {
  const video=require('./video-guides.cjs').select(terms,source,recent);
  if(video){
    const rest=video.remaining.length?await follow(video.remaining,catalog,signal,recent,turn,get):[];
    if(video.queue.length)return [...video.queue,...rest];
    const query=require('./video-guides.cjs').next(terms,turn,
      title=>recent.has(hash('https://en.wikipedia.org/wiki/'+encodeURIComponent(title.replaceAll(' ','_')))));
    if(!query)return rest;
    const results=await wiki(query,signal,get,true);
    const relevant=results.filter(d=>normalize(d.title)===normalize(query)).slice(0,1).filter(d=>!recent.has(d.key));
    return [...relevant,...rest];
  }
  const variants = terms.map((t) => [
    t,
    ...alternatives.filter(([re]) => re.test(t)).flatMap(([, a]) => a),
  ]);
  const tech =
    variants.some((a) => a.length > 1) || terms.some((t) => tokens(t).includes('coding'));
  const priority = tech ? Object.keys(technical) : [];
  const groups = await Promise.all(priority.map((area) => library(area, signal, get)));
  const docs = groups.flat();
  const pool = new Map();
  function add(page) {
    if (page && !recent.has(page.key) && !pool.has(page.key)) pool.set(page.key, page);
  }
  for (let n = 0; n < 3; n++)
    for (const words of variants) {
      const query = words[(turn * 3 + n) % words.length];
      for (const d of rank(query, docs)) {
        const name = normalize(d.title);
        if (
          !(' ' + name + ' ').includes(' ' + normalize(query) + ' ') &&
          !tokens(query).every((t) => tokens(name).includes(t))
        )
          continue;
        add(d);
      }
    }
  for (const entry of guides.discover(terms, recent, source)) add(entry);
  if (pool.size < 4) {
    const words = variants[turn % variants.length];
    const idx = Math.floor(turn / variants.length);
    const term = words[idx % words.length];
    const queries = [
      term,
      term + ' examples',
      term + ' techniques',
      term + ' best practices',
      term + ' implementation',
      term + ' patterns',
      term + ' methods',
    ];
    const query = queries[Math.floor(idx / words.length) % queries.length];
    const original = words[0];
    if (!group(original) && term === original && !softwareTopic(original)) {
      const found = await wiki(query, signal, get, true);
      for (const page of rank(original, found)) if (suitable(original, page)) add(page);
    }
    if (!pool.size && term === original && (turn % 10 === 0 || group(term))) {
      const related = await plan([term], catalog, signal, get, recent);
      for (const d of related.queue)
        if (
          !tech ||
          !/account verification|hardware testing|mime type|assettypeverification/i.test(d.title)
        )
          add(d);
    }
  }
  return [...pool.values()];
}

const guidesFor = (terms, recent = new Set()) => guides.discover(terms, recent, source);
module.exports = { guidesFor, suitable, follow, parse, plan, article, rank, source, valid, expand };
