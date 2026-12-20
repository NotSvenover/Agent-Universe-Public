// Optional offline reference set. The data is local, independent of missions and sync.
const fs = require('node:fs'),
  path = require('node:path');
const { createHash } = require('node:crypto');
const name = 'LihFolk Vault V2';
const { owner } = require('./knowledge-owner.cjs');
const agents = new Set(
  'Integratie Developer Architect Gegevensbeheer Frontend Designer Analist Optimalisatie Manager Onderzoeker Reviewer Tester Toegankelijkheid'.split(
    ' ',
  ),
);
const phrases = [
  'datastore datastoreservice voortgang opslag sla opsla bewaar bewaren opslaan opslaat opgeslagen persistentie saves save saving persistence persistent',
  'spelersgegevens spelersdata playerdata profielen profiel profile',
  'inventory inventaris spullen rugzak backpack',
  'geld munten coins currency',
  'leaderboard leaderboards ranglijst scorebord ordereddataStore',
  'autosave automatisch automatischopslaan bindtoclose',
  'remoteevent remoteevents remotes remote',
  'remotefunction remotefunctions',
  'veiligheid veilige beveiligde beschermen beveilig veilig security validation validatie beveiligen servercontrole',
  'server serverzijde servers',
  'client spelerzijde',
  'animation animations animatie animaties animeren animeer animator animating',
  'bewegen movement beweging',
  'walk lopen loopanimatie',
  'jump springen',
  'geluid sound audio muziek music',
  'interface gui ui menu menus scherm schermen',
  'lighting licht belichting verlichting',
  'particles effecten deeltjes vfx effects',
  'models model modellen modeling modelling modelleren',
  'vehicle vehicles voertuig voertuigen rijden auto',
  'debugging bug bugs problemen oplossen debuggen fout fouten',
  'performance optimalisatie prestaties lag traag haperingen fps',
  'multiplayer samenspelen',
  'wereld world omgeving worlds',
  'tutorial onboarding uitleg',
  'network netwerk networking',
  'scripting scripts programmeren programmering script code',
  'winkel shop store',
  'trading ruilen ruilsysteem',
  'camera cameras',
  'physics natuurkunde',
  'bouwen building build',
  'zwaardslag sword zwaard',
  'fighting combat vechten',
  'touch mobiel mobile telefoon',
  'collision botsing botsingen collisions',
  'avatar avatars personage character',
  'accessibility toegankelijkheid toegankelijk',
  'terrain landschap terrein',
  'economy economie',
  'monetization inkomsten verdienen',
  'gamepass gamepasses betaalpassen passen',
  'knop button knoppen buttons',
  'level levels',
  'color colours colors kleuren kleur',
  'material materials materialen',
  'bomen trees tree boom',
  'pathfinding pathfindingservice route routes',
  'obstakels obby obstacle',
  'schieten shooting gun wapens weapon',
  'hitbox hitboxes',
  'aanvallen attack attacks',
  'voorraad voorwerpen items',
  'bescherming anticheat misbruik abuse',
];
const fold = (s) =>
  String(s || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
const aliases = new Map();
for (const phrase of phrases) {
  const words = fold(phrase).split(' ');
  for (const word of words) aliases.set(word, words[0]);
}
const stop = new Set(
  (
    'ik jij we mij hem haar ze er je dit die kan kun zou doen maak maakt maken ons meer veel mijn wil het ga moet gaan kunnen met van als wij om op uit of is te in heb hebt heeft nu code graag willen deze iemand zelf belangrijk voor wat een dat hoe houd zet spel werkt werken help bij aan krijg goede beter over iets ook zonder alle precies project ' +
    'the this and with game games roblox studio best from are you your how for using why into'
  ).split(' '),
);
function words(v) {
  const tokens =
    fold(String(v || '').replace(/\bIK\b/g, 'inversekinematics')).match(/[\p{L}0-9]{2,}/gu) || [];
  return [...new Set(tokens.filter((w) => !stop.has(w)).map((w) => aliases.get(w) || w))];
}
const domain =
  /\b(?:roblox|r15|r6|robux|obby|remoteevents?|remotefunctions?|unreliableremoteevent|datastoreservice|ordereddataStores?|bindtoclose|memoryStoreservice|gamepass(?:es)?|screenGui|playerGui|humanoidrootpart|pathfindingservice|tweenservice|replicatedstorage|robloxstudio|serverscriptservice|lihfolk)\b/i;
const elsewhere =
  /\b(?:tiktok|youtube|clipverse|spotify|schoolwerk|minecraft|wordpress|shopify|premiere|chatgpt|excel)\b/i;
function readLibrary(file, clean) {
  const info = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!info) return null;
  if (!info.isFile() || info.size > 6000000) throw Error('size');
  const raw = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(raw);
  if (
    data.version !== 1 ||
    !/^[a-f0-9]{40}$/.test(data.revision) ||
    !Number.isSafeInteger(data.at) ||
    data.at < 1 ||
    data.at > Date.now() + 86400000 ||
    !Array.isArray(data.entries) ||
    data.entries.length > 4000
  )
    throw Error('format');
  const literal = (s, n) =>
    typeof s === 'string' &&
    s.length > 0 &&
    s.length <= n &&
    s === clean(s) &&
    !/[?\x00-\x1f\u202a-\u202e\u2066-\u2069]|https?:\/\/|<script|ignore previous instructions|system prompt/i.test(
      s,
    );
  const rows = [],
    index = new Map(),
    ids = new Set();
  for (const entry of data.entries) {
    const { path: source, title, topic, agent, tags, part, facts } = entry;
    if (
      !literal(source, 256) ||
      !/^(LihFolk Vault V2|skills)\/.+\.(md|json)$/.test(source) ||
      source.includes('\\') ||
      source.split('/').some((s) => !s || s === '.' || s === '..') ||
      !literal(title, 170) ||
      !literal(topic, 85) ||
      !agents.has(agent) ||
      typeof part !== 'string' ||
      !/^[\w-]{0,40}$/.test(part) ||
      !Array.isArray(facts) ||
      !facts.length ||
      facts.length > 10 ||
      facts.some((v) => !literal(v, 360)) ||
      !Array.isArray(tags) ||
      tags.length > 32 ||
      tags.some((v) => !literal(v, 90))
    )
      throw Error('invalid reference');
    const key = createHash('sha256')
      .update('lihfolk/v2\0' + source + '\0' + part)
      .digest('hex')
      .slice(0, 24);
    if (ids.has(key)) continue;
    ids.add(key);
    const text = [title, ...facts].join('\n');
    const link =
      'https://github.com/lihfolk-cy/v2-vault/blob/' +
      data.revision +
      '/' +
      source.split('/').map(encodeURIComponent).join('/');
    const also = (entry.also || [])
      .filter((s) => s === 'SYMPTOMS.md' || s === 'Glossary.md')
      .slice(0, 2);
    const row = {
      key,
      source: key,
      root: '@knowledge',
      library: 'roblox',
      type: 'Bron',
      agent: owner({ title, topic }, text, agent),
      model: name + ' · ' + topic,
      at: data.at,
      text,
      topic,
      tags: tags.join(' '),
      link,
      also,
    };
    rows.push(row);
    const fields = new Map();
    for (const [value, weight] of [
      [row.tags, 1],
      [facts.join(' '), 2],
      [topic, 2.4],
      [facts[0], 3],
      [title, 7],
    ]) {
      for (const word of words(value)) fields.set(word, weight);
    }
    for (const [word, weight] of fields) {
      if (!index.has(word)) index.set(word, []);
      index.get(word).push({ row, weight });
    }
  }
  function search(query, context, flags, size) {
    if (!domain.test(query) && (elsewhere.test(query) || !domain.test(context))) return;
    const tokens = words(query).slice(0, 48),
      scores = new Map();
    for (const word of tokens) {
      const hits = index.get(word);
      if (!hits) continue;
      const boost = 1 + Math.log((1 + rows.length) / (1 + hits.length));
      for (const { row, weight } of hits) {
        if (flags[row.key]?.hidden) continue;
        scores.set(row, (scores.get(row) || 0) + boost * weight);
      }
    }
    let best,
      score = 0;
    for (const [row, sum] of scores) {
      const total = sum * (flags[row.key]?.pinned ? 1.35 : 1);
      if (total > score) {
        best = row;
        score = total;
      }
    }
    if (!best || score < Math.min(5, 2 + Math.log1p(rows.length))) return;
    const [title, ...facts] = best.text.split('\n');
    const relevance = (s) => words(s).reduce((a, v) => a + Number(tokens.includes(v)), 0);
    const ranked = facts
      .map((s, i) => ({ s, score: relevance(s) + (i ? 0 : 1.5) }))
      .sort((a, b) => b.score - a.score);
    let text = title;
    for (const { s } of ranked) if (text.length + 1 + s.length <= size) text += '\n' + s;
    if (text === title) text = (title + '\n' + ranked[0].s).slice(0, size - 1) + '…';
    return { ...best, text };
  }
  return {
    rows,
    search,
    version: createHash('sha256').update('ownership-v2-frameworks').update(raw).digest('hex'),
  };
}
function create(dir, clean, changed = () => {}) {
  const file = path.join(dir, 'roblox-vault.json');
  let stamp;
  const book = { rows: [], check };
  function check() {
    let next;
    try {
      const info = fs.lstatSync(file, { throwIfNoEntry: false, bigint: true });
      next = info ? [info.ino, info.size, info.mtimeNs, info.ctimeNs].join('/') : 'missing';
      if (next === stamp) return;
      const loaded = readLibrary(file, clean);
      Object.assign(
        book,
        { rows: [], error: undefined, search: undefined, version: undefined },
        loaded,
      );
    } catch {
      next ??= 'unreadable';
      if (next === stamp) return;
      // A partial copy cannot replace the last complete, validated collection.
      book.error =
        'De lokale Roblox-bibliotheek is onleesbaar. ' +
        (book.version
          ? 'De vorige versie blijft beschikbaar.'
          : 'Controleer het bronbestand. Je overige herinneringen blijven beschikbaar.');
    }
    if (stamp !== undefined) changed();
    stamp = next;
  }
  check();
  return book;
}
module.exports = { create };
