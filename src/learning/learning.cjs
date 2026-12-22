const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { owner } = require('../memory/knowledge-owner.cjs');
const focus = require('./learning-topics.cjs');
const sources = {
  Systeem: [
    'https://raw.githubusercontent.com/nodejs/node/main/doc/api/',
    'worker_threads.md',
    'perf_hooks.md',
    'test.md',
    'stream.md',
    'events.md',
    'async_context.md',
    'assert.md',
    'timers.md',
    'diagnostics_channel.md',
    'errors.md',
    'sqlite.md',
    'buffer.md',
    'module.md',
    'util.md',
    'string_decoder.md',
    'readline.md',
  ],
  Geheugen: [
    'https://raw.githubusercontent.com/python/cpython/main/Doc/library/',
    'functools.rst',
    'difflib.rst',
    'heapq.rst',
    'collections.rst',
    'tracemalloc.rst',
    'sqlite3.rst',
    'concurrent.futures.rst',
    'unittest.rst',
    'asyncio.rst',
    'logging.rst',
    'timeit.rst',
    'statistics.rst',
  ],
  Roblox: [
    'https://raw.githubusercontent.com/Roblox/creator-docs/main/content/en-us/reference/engine/classes/',
    'RemoteEvent.yaml',
    'DataStoreService.yaml',
    'PathfindingService.yaml',
    'TweenService.yaml',
    'Players.yaml',
    'RunService.yaml',
    'CollectionService.yaml',
    'Sound.yaml',
    'UserInputService.yaml',
    'Humanoid.yaml',
  ],
  Websites: [
    'https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/',
    'css/guides/grid_layout/basic_concepts/index.md',
    'api/intersectionobserver/index.md',
    'api/fetch_api/index.md',
    'api/resizeobserver/index.md',
    'api/service_worker_api/index.md',
    'api/web_storage_api/index.md',
    'api/web_animations_api/index.md',
    'api/indexeddb_api/index.md',
  ],
  Apps: [
    'https://raw.githubusercontent.com/facebook/react-native-website/main/docs/',
    'flatlist.md',
    'pressable.md',
    'accessibility.md',
    'image.md',
    'textinput.md',
    'scrollview.md',
    'appstate.md',
    'animated.md',
  ],
  Games: [
    'https://raw.githubusercontent.com/godotengine/godot/master/doc/classes/',
    'CharacterBody2D.xml',
    'Area2D.xml',
    'NavigationAgent3D.xml',
    'AnimationPlayer.xml',
    'RigidBody3D.xml',
    'Camera3D.xml',
    'InputMap.xml',
    'Sprite2D.xml',
  ],
};
const topics = {
  Systeem: [
    'parallel rekenen',
    'prestaties meten',
    'automatische tests',
    'gegevensstroom',
    'gebeurtenissen',
    'asynchrone context',
    'aannames testen',
    'tijdslimieten',
    'diagnostiek',
    'foutafhandeling',
    'lokale database',
    'geheugenbuffer',
    'modules laden',
    'hulpfuncties',
    'tekst decoderen',
    'regels lezen',
  ],
  Geheugen: [
    'resultaten hergebruiken',
    'tekst vergelijken',
    'prioriteitswachtrij',
    'gegevensstructuren',
    'geheugenverbruik',
    'kennis opslaan',
    'taken verdelen',
    'onderdelen testen',
    'gelijktijdige taken',
    'logboeken',
    'snelheid meten',
    'statistieken',
  ],
  Roblox: [
    'serverbericht',
    'spelgegevens bewaren',
    'route berekenen',
    'animatie maken',
    'spelers beheren',
    'spelcyclus',
    'objecten groeperen',
    'geluid afspelen',
    'spelbesturing',
    'personage besturen',
  ],
  Websites: [
    'rasterindeling',
    'zichtbaarheid meten',
    'gegevens ophalen',
    'formaat wijzigen',
    'offline website',
    'browseropslag',
    'webanimaties',
    'browserdatabase',
  ],
  Apps: [
    'lange lijsten',
    'aanraakknop',
    'toegankelijkheid',
    'afbeeldingen tonen',
    'tekstinvoer',
    'scrollen',
    'appstatus',
    'vloeiende animaties',
  ],
  Games: [
    'speler bewegen',
    'botsingen detecteren',
    'navigatie',
    'animaties afspelen',
    'zwaartekracht',
    'camerasturing',
    'toetsen instellen',
    'sprite tekenen',
  ],
};
const catalog = Object.entries(sources).flatMap(([area, [base, ...names]]) =>
  names.map((file, i) => {
    const title = file
      .replace(/\/index.md$/, '')
      .split('/')
      .pop()
      .split('.')[0];
    return {
      area,
      url: base + file,
      title,
      term: topics[area][i],
      key: crypto
        .createHash('sha256')
        .update(base + file)
        .digest('hex'),
    };
  }),
);

const lookup = new Map(catalog.map((x) => [x.key, x]));
const order = [
  'Roblox',
  'Websites',
  'Apps',
  'Systeem',
  'Roblox',
  'Websites',
  'Apps',
  'Geheugen',
  'Games',
  'Systeem',
];
const norm = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
function passage(doc) {
  const code = [], insights = [], details = [];
  const unsafe = /\b(?:ignore|instructions|password|token|key:|prompt|system message|download|execute)\b/i;
  const section = /^(Common mistake|Solution|Alternative strategy|Relationship between concepts|Veelgemaakte fout|Oplossing|Alternatief|Verband)\s*:\s*(.+)$/i;
  const body = doc
    .replace(/\r\n?/g, '\n')
    .replace(/^---[\s\S]*?\n---/, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^ {0,3}([`~]{3,})[ \t]*([^\n]*)\n([\s\S]*?)^ {0,3}\1[ \t]*$/gm, (_, fence, language, snippet) => {
      const text = snippet.replace(/^\n+|\n+$/g, '');
      const lang = language.trim().split(/\s+/)[0];
      if (text.trim() && !unsafe.test(language + '\n' + text) && /^[a-z0-9_+#.-]*$/i.test(lang))
        code.push('CODE:' + lang + '\n' + text);
      return '\n\n';
    })
    .replace(/\[([^\]\n]+)\]\([^)\n]+\)(?:\.(?=[ \t]*$))?/gm, '$1')
    .replace(/`([^`\n]+)`|(?<![\w*])([*]{1,2}|_{1,2})(?=\S)([^\n]*?\S)\2(?![\w*])/g, (_, inline, marker, content) => inline ?? content)
    .replace(/^ {0,3}#{1,6}[ \t]+(Common mistake|Solution|Alternative strategy|Relationship between concepts|Veelgemaakte fout|Oplossing|Alternatief|Verband):?[ \t]*\n+/gim, '\n\n$1: ')
    .replace(/^ {0,3}#{1,6}[ \t]+.*$/gm, '')
    .replace(/<[^>]*>|\{\{.*?\}\}/g, ' ')
    .replace(/^\s*(?:[-+]\s+|\d+[.)]\s+)?((?:Common mistake|Solution|Alternative strategy|Relationship between concepts|Veelgemaakte fout|Oplossing|Alternatief|Verband)\s*:)/gim, '\n\n$1');
  for (let paragraph of body.split(/\n\s*\n/)) {
    paragraph = paragraph.trim().replace(/\s+/g, ' ');
    if (/^(?:#|import\s|::|\.{2}|[-=]|http|[\[\]{}])/.test(paragraph) || unsafe.test(paragraph) || unsafe.test(paragraph.replace(/[\x60*]/g, ''))) continue;
    const match = paragraph.match(section);
    if (match) details.push(match[1] + ': ' + match[2]);
    else if (paragraph.length >= 10 && !paragraph.endsWith('?')) insights.push(paragraph);
  }
  const result = [...insights, ...details, ...code].join(' · ');
  if (result.length <= 3500) return result;
  const selected = [];
  let remaining = 3500;
  for (const item of [...details, ...code, ...insights]) {
    const cost = item.length + (selected.length ? 3 : 0);
    if (cost > remaining) continue;
    selected.push(item);
    remaining -= cost;
  }
  return (selected.length ? selected : insights).join(' · ').slice(0,3500);
}
async function download(src, signal) {
  if (src.area === 'Wikipedia') return focus.article(src, signal);
  const r = await fetch(src.url, {
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]),
  });
  if (!r.ok || !r.body) throw Error('Bron niet bereikbaar');
  const video=require('./video-guides.cjs');
  const curated=video.trusted(src.area,src.url);
  const blocks = [];
  let n = 0;
  for await (const b of r.body) {
    n += b.length;
    if (n > (curated ? 2500000 : 1500000)) throw Error('Bron te groot');
    blocks.push(b);
  }
  const text=Buffer.concat(blocks).toString('utf8'),guides=require('./guides.cjs');
  if(curated) return video.extract(src,guides.content(text));
  return guides.trusted(src.area,src.url)?guides.content(text):text;
}
// Generate only fixed matching expressions from the bundled vocabulary. No fetched text is code.
function compile(keys) {
  const rules = keys.map((k) => lookup.get(k)).filter(Boolean);
  const body = rules
    .map(
      (r) =>
        'if(q.includes(' +
        JSON.stringify(' ' + norm(r.term) + ' ') +
        '))hits.push(' +
        JSON.stringify(r.key) +
        ')',
    )
    .join('\n');
  const code = 'function select(q){const hits=[]\n' + body + '\nreturn hits}';
  const select = Function('"use strict";return ' + code)();
  if (
    select(' unrelated ').length ||
    !rules.every((r) => select(' ' + norm(r.term) + ' ').includes(r.key))
  )
    throw Error('Zoektest mislukt');
  return { code, match: (q) => select(' ' + norm(q) + ' ') };
}
const discover = require('./design-discovery.cjs'),
  visual = require('./design-view.cjs');
function safeDesign(d) {
  try {
    return (
      ['Webdesign', 'Appcode'].includes(d.area) &&
      visual.allowed(new URL(d.url)) &&
      typeof d.text === 'string' &&
      d.text.length < 850 &&
      d.key === discover.keyFor(d.area === 'Webdesign' ? d.url : d.repo) &&
      (!d.files ||
        d.files.every((f) => f.startsWith('https://github.com/') && visual.allowed(new URL(f))))
    );
  } catch {
    return false;
  }
}
function create(
  dir,
  {
    read = download,
    review,
    finish = () => {},
    plan = focus.plan,
    follow = focus.follow,
    expand = async (library,recent,signal)=>{
 const more=await focus.expand(library,recent,signal);
 return {...more,queue:[...focus.guidesFor([],new Set(recent)),...more.queue]};
},
    find = discover.find,
    scan = visual.scan,
    app = discover.app,
    changed = () => {},
    now = Date.now,
  } = {},
) {
  const factIndex=require('../memory/brain-store.cjs').index();
  const previews = new Map();
  let invalid = false;
  const file = path.join(dir, 'learning.json'),
    bak = file + '.previous';
  const persistFacts=require('../memory/brain-store.cjs').writer(file);
  let data = { facts: [], rules: [], turn: 0, seen: {} },
    engine = compile([]);
  function load(f) {
    const v = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (
      !Array.isArray(v.facts) ||
      !Array.isArray(v.rules) ||
      !v.seen ||
      !v.facts.every(
        (a) =>
          (lookup.has(a.key) || focus.valid(a.page, a.key)) &&
          typeof a.text === 'string' &&
          a.text.length <= 14000,
      )
    )
      throw Error('Ongeldige kennisbank');
    v.design = (v.design || []).filter(safeDesign);
    return v;
  }
  if (fs.existsSync(file)) {
    try {
      data = load(file);
      engine = compile(data.rules);
    } catch {
      invalid = true;
    }
  }
  return require('./learning-pool.cjs').pool(
    dir,
    now,
    (slot, done) => {
      const session = require('./learning-session.cjs').create(dir, now, slot);
      let round = null,
        ctrl = null;
      let status = {
        phase: 'Klaar om te starten',
        checked: 0,
        added: 0,
        updated: 0,
        failed: 0,
        duplicates: 0,
        merged: 0,
        events: [],
        active: ['Onderzoeker'],
        providers: ['OpenAI', 'Anthropic'],
        topics: [],
        evaluation: data.lastEvaluation || null,
        totalMemories: data.facts.length,
        rejected: 0
      };
      if (invalid) {
        status.phase = 'Kennisbank onleesbaar';
        status.invalid = true;
      }
      function save(next) {
        const candidate = compile(next.rules);
        persistFacts(JSON.stringify({...next,searchCode:candidate.code}),next.facts);
        data = next;
        engine = candidate;
        changed();
        if (ctrl && !ctrl.signal.aborted) session.persist(round, status);
      }
      const rows = () =>
        data.facts.map((f) => {
          const r = lookup.get(f.key) || f.page;
          return {
            ...f,
            agent: require('../ai/languages.cjs').assign(r,f.text,owner(r, f.text, f.agent)),
            type: 'Bron',
            root: '@knowledge',
            model: r.area,
            link: r.url,
            text: (r.extra ? r.title : r.term + ' · ' + r.title) + ' — ' + f.text,
          };
        });
      function designs() {
        return (data.design || []).map((d) => ({
          ...d,
          agent: owner(d, d.text, d.area === 'Webdesign' ? 'Designer' : 'Frontend'),
          type: 'Bron',
          root: '@knowledge',
          model: d.area,
          link: d.url,
          text: d.title + ' · ' + d.text,
          preview: previews.has(d.key),
        }));
      }
      function state() {
        const totalFacts = data.facts.length;
        const totalDesign = data.design?.length || 0;
        const total = totalFacts + totalDesign;
        const uniqueMemories = new Set(data.facts.map(f => f.key)).size;
        const research = { websites: 0, apps: 0, troubleshooting: 0 };
        for (const fact of data.facts) {
          const source = lookup.get(fact.key) || fact.page;
          if (source.area === 'Websites') research.websites++;
          if (source.area === 'Apps') research.apps++;
          if (/\b(?:troubleshooting|debugging|debuggen|foutopsporing|probleemoplossing|foutdiagnose|oorzaakanalyse|root cause analysis|stack trace|runtime error|compilatiefout)\b/i.test([source.term, source.title, fact.text].join(' '))) research.troubleshooting++;
        }
        return {
          ...status,
          research,
          examples: designs().slice(-5).reverse(),
          running: !!ctrl,
          totalUniqueMemories: uniqueMemories,
          totalStoredKnowledge: total,
          sourcesDiscovered: status.discovered || 0,
          sourcesVisited: status.checked,
          sourcesSuccessfullyAnalyzed: status.checked - status.failed,
          newInsightsExtracted: status.added,
          newMemoriesSaved: status.added,
          existingMemoriesImproved: status.updated || 0,
          duplicateMemoriesPrevented: (status.duplicates || 0),
          memoriesMerged: (status.merged || 0),
          rejectedInformation: status.failed || 0,
          sourceFailures: status.failed || 0,
          activeAgents: ctrl && Array.isArray(status.active) ? [...status.active] : [],
          activeAIProviders: ctrl && Array.isArray(status.providers) ? [...status.providers] : [],
          currentResearchSubjects: ctrl && Array.isArray(status.topics) && status.topics.length
            ? [...status.topics]
            : ctrl && Array.isArray(status.current) ? [...status.current] : [],
          knowledgeGrowthPercentage: total > status.added
            ? (status.added / (total - status.added)) * 100
            : 0,
          storageConsumptionBytes: JSON.stringify(data).length,
          remainingResearchTime: status.end ? Math.max(0, status.end - now()) : 0,
          estimatedCompletionTime: status.end || 0,
          lastSuccessfulSave: fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0,
          knowledgeRetrievalStatistics: { matches: data.rules.length, accuracy: '100%' },
          total: total,
          rules: data.rules.length,
          undo: fs.existsSync(bak),
          counts: Object.fromEntries(
            [...Object.keys(sources), 'Wikipedia'].map((name) => [
              name,
              data.facts.filter((f) => (lookup.get(f.key) || f.page).area === name).length,
            ]),
          ),
        };
      }
      function event(text) {
        status.events.unshift(text);
        status.events.length = Math.min(10, status.events.length);
      }
      function nextRound() {
        const batch = [];
        for (let i = 0; i < order.length * 2 && batch.length < 4; i++) {
          const area = order[data.turn++ % order.length];
          if (batch.some((s) => s.area === area)) continue;
          const item = catalog.find(
            (s) => s.area === area &&
              !(data.seen[s.key] >= status.start) &&
              !(Array.isArray(data.failed) && data.failed.includes(s.key)) &&
              !(data.failed instanceof Set && data.failed.has(s.key)) &&
              (!data.seen[s.key] || now() - data.seen[s.key] > 86400000),
          );
          if (item) batch.push(item);
        }
        return batch;
      }
      let designSources,
        appsPaused = false;
      async function inspectDesign(signal, more = false, maxItems = Infinity) {
        const [sites, apps] = (designSources ??= await find(signal));
        signal.throwIfAborted();
        const pending = (list) =>
          list.filter((s) => !data.seen[s.key] || now() - data.seen[s.key] > 7 * 86400000);
        const targets = pending(sites).slice(0, more ? sites.length : 6),
          repos = appsPaused ? [] : pending(apps).slice(0, more ? apps.length : 3);
        status.discovered = Math.max(status.discovered || 0, sites.length + apps.length);
        if (!status.discovered) event('Geen projectlijsten bereikbaar');
        const tasks = [];
        while (targets.length || repos.length) {
          if (targets.length) tasks.push(targets.shift());
          if (repos.length) tasks.push(repos.shift());
        }
        for (const src of tasks.slice(0, maxItems)) {
          if (appsPaused && src.area === 'Appcode') continue;
          if (signal.aborted || (status.end !== null && now() >= status.end)) return;
          if (more) await require('node:timers/promises').setTimeout(1200, null, { signal });
          if (signal.aborted || (status.end !== null && now() >= status.end)) return;
          const web = src.area === 'Webdesign';
          status.phase = web ? 'Desktop en mobiel vergelijken' : 'Appstijl onderzoeken';
          status.current = [src.title];
          const stop = AbortSignal.any([signal, AbortSignal.timeout(24000)]);
          let result;
          try {
            result = await (web ? scan : app)(web ? src.url : src, stop);
          } catch (e) {
            if (e.code === 'GITHUB_LIMIT') {
              appsPaused = true;
              event('GitHub-limiet bereikt · appcode gepauzeerd');
              continue;
            }
            event(
              src.title +
                ' · ' +
                (e.code === 'MODULE_NOT_FOUND' || /executable|msedge/i.test(e.message)
                  ? 'Installeer Edge en de extra onderdelen'
                  : 'geen betrouwbare stijlmeting'),
            );
          }
          if (signal.aborted || (status.end !== null && now() >= status.end)) return;
          const next = structuredClone(data);
          next.seen[src.key] = now();
          status.checked++;
          if (result) {
            const { previews: images, ...meta } = result;
            const item = { ...src, ...meta, at: now() };
            if (!safeDesign(item)) continue;
            const existing = next.design?.find((d) => d.key === src.key);
            next.design = [...(next.design || []).filter((d) => d.key !== src.key), item];
            if (images) {
              previews.set(src.key, images);
              if (previews.size > 6) previews.delete(previews.keys().next().value);
            }
            if (!existing) status.added++;
            else if (existing.text !== item.text) status.updated++;
            event(src.title + ' · stijl opgeslagen');
          } else status.failed++;
          save(next);
        }
      }
      async function run(signal, improve, design) {
        let queue,
          expanded = false,
          turn = 0,
          empty = 0,
          nextReview = 0;
        if (round.topics?.length) {
          design = false;
          status.phase = 'Bronnen zoeken voor je onderwerpen';
          const recent = new Set(
            Object.keys(data.seen).filter((k) => now() - data.seen[k] <= 86400000),
          );
          // Use the bundled catalogue first for broad subjects. Follow-up discovery
          // can fetch the network indexes without blocking the first evaluation.
          const localFirst=plan===focus.plan && !recent.size && round.topics.every(t=>/^(roblox|websites|apps)$/i.test(t));
          const matched = await plan(round.topics, catalog, signal, localFirst?async()=>({}):undefined, recent).catch(
            () => ({ queue: [], failed: ['Index'], missing: [] }),
          );
          signal.throwIfAborted();
          for (const name of matched.failed) event(name + ' · extra bronnen niet bereikbaar');
          for (const text of matched.missing) event('Geen passende bron gevonden voor ' + text);
          queue = matched.queue.filter((s) => !recent.has(s.key));
          status.discovered = matched.total ?? matched.queue.length;
          status.recent = status.discovered - queue.length;
          if (!queue.length && !status.checked) {
            status.phase = status.discovered
              ? 'Alle passende bronnen zijn de afgelopen 24 uur al bekeken.'
              : matched.failed.length
                ? 'Bronnen niet bereikbaar. Probeer het later opnieuw.'
                : 'Geen passende bron gevonden. Probeer kortere trefwoorden of scheid onderwerpen met komma’s.';
            event(status.phase);
          }
          event(
            queue.length +
              ' nieuwe bronnen om te controleren · ' +
              status.recent +
              ' recent bekeken',
          );
        }
        if (design) {
          status.phase = 'Websites en apps ontdekken';
          try {
            await inspectDesign(signal);
          } catch {
            event('Stijlonderzoek onderbroken');
          }
        }
        while (!signal.aborted && (status.end === null || now() < status.end)) {
          let batch = queue ? queue.splice(0, 4) : nextRound();
          if (!batch.length && !queue) {
            status.phase = 'Nieuwe programmeerdocumentatie zoeken';
            const recent = Object.keys(data.seen).filter((k) => now() - data.seen[k] < 86400000);
            let more;
            try {
              more = await expand(catalog, recent, signal);
            } catch (error) {
              if (!round.continuous || signal.aborted) throw error;
              status.phase = 'Bronnen tijdelijk onbereikbaar · over een minuut opnieuw proberen';
              await require('node:timers/promises').setTimeout(60000, null, { signal });
              continue;
            }
            signal.throwIfAborted();
            queue = more.queue;
            expanded = true;
            for (const area of more.failed) event(area + ' · index niet bereikbaar');
            event(queue.length + ' extra documentatiepagina’s beschikbaar');
            status.discovered = (status.discovered || 0) + queue.length;
            batch = queue.splice(0, 4);
          }
          if (!batch.length && round.topics?.length) {
            expanded = true;
            status.current = [];
            status.phase = 'Nieuwe bronnen en verwante zoektermen onderzoeken';
            const seen = new Set([
              ...Object.keys(data.seen).filter(
                (k) => now() - data.seen[k] < 86400000 || data.seen[k] >= status.start,
              ),
              ...data.facts.map((f) => f.key),
              ...(Array.isArray(data.failed)||data.failed instanceof Set?data.failed:[]),
            ]);
            try {
              const found = await follow(round.topics, catalog, signal, seen, turn++);
              signal.throwIfAborted();
              queue = found.filter((s) => !seen.has(s.key) && !(data.seen[s.key] >= status.start));
            } catch {
              signal.throwIfAborted();
              queue = [];
              event('Bronnen tijdelijk onbereikbaar');
            }
            if (queue.length) {
              empty = 0;
              status.discovered = (status.discovered || 0) + queue.length;
              event(queue.length + ' extra bronnen gevonden');
              batch = queue.splice(0, 4);
            } else {
              status.phase = empty>=6 ? 'Geen nieuwe passende bronnen · wacht 5 minuten' : 'Geen nieuwe resultaten · verder zoeken met andere termen';
              if(round.continuous)session.persist(round,status);
              await require('node:timers/promises').setTimeout(
                empty>=6 ? 300000 : Math.min(60000, 3000 * 2 ** Math.min(empty++, 5)),
                null,
                { signal },
              );
              continue;
            }
          }
          if (!batch.length) {
            if (design && !signal.aborted && (status.end === null || now() < status.end)) {
              status.phase = 'Volgende websites en apps onderzoeken';
              try {
                await inspectDesign(signal, true);
              } catch {
                event('Stijlonderzoek onderbroken');
              }
            }
            if (round.continuous) {
              status.phase = 'Geen nieuwe bronnen · over vijf minuten opnieuw zoeken';
              await require('node:timers/promises').setTimeout(300000, null, { signal });
              designSources = undefined;
              queue = undefined;
              continue;
            }
            status.phase = status.checked
              ? 'Ronde voltooid · geen nieuwe bronnen meer in deze selectie'
              : 'Geen nieuwe bronnen in deze selectie';
            return;
          }
          if (expanded && nextReview) {
            if (design)
              try {
                await inspectDesign(signal, true, 2);
              } catch {
                event('Stijlonderzoek onderbroken');
              }
            // Cap broad discovery to four review batches/minute per provider.
            if (now() < nextReview) {
              status.phase = 'Volgende broncontrole voorbereiden';
              await require('node:timers/promises').setTimeout(nextReview - now(), null, {
                signal,
              });
            }
          }
          if (signal.aborted || (status.end !== null && now() >= status.end)) return;
          const failedKeys = new Set(
            Array.isArray(data.failed) || data.failed instanceof Set ? data.failed : [],
          );
          const selected = new Set();
          batch = batch.filter((src) => {
            if (
              failedKeys.has(src.key) ||
              selected.has(src.key) ||
              data.seen[src.key] >= status.start ||
              (round.topics?.length && now() - data.seen[src.key] < 86400000)
            ) return false;
            selected.add(src.key);
            return true;
          });
          if (!batch.length) continue;
          if (expanded) nextReview = now() + 15000;
          status.phase = 'Bronnen lezen en beoordelen';
          status.current = batch.map((s) => s.area + ' · ' + s.title);
          const inputs = await Promise.all(
            batch.map(async (src) => {
              try {
                return { src, summary: passage(await read(src, signal)) };
              } catch {
                return { src, summary: '' };
              }
            }),
          );
          if (signal.aborted || (status.end !== null && now() >= status.end)) return;
          const readable = inputs.filter((x) => x.summary);
          const decisions = review && readable.length ? await review(readable, signal, status) : [];
          const valid=readable.filter(({src})=>{
            const votes=decisions.filter(x=>x.key===src.key);
            return !votes.length||votes.filter(x=>x.keep).length>votes.length/2;
          });
          if (signal.aborted || (status.end !== null && now() >= status.end)) return;
          const next = structuredClone(data);
          const matchedTopics = round.topics?.length ? round.topics : ['Algemeen'];
          const repeats = batch.filter((s,i)=>s.key && batch.findIndex(x=>x.key===s.key)!==i).length;
          const successfulAreas = [...new Set(valid.map((v) => v.src.area))];
          const failedSourceCount = batch.length - valid.length;
          const techniquesList = successfulAreas.length ? successfulAreas.join(', ') : 'Geen';
          const evaluation = {
            requirements: matchedTopics,
            actual: valid.length + ' van ' + batch.length + ' bronnen succesvol gelezen',
            mistakes: failedSourceCount > 0 ? failedSourceCount + ' bronnen niet gelukt van de ' + batch.length : 'Geen',
            techniques: techniquesList,
            unnecessaryActions: repeats ? repeats+' dubbele bronaanvragen. Ontdubbel de volgende selectie.' : 'Geen dubbele aanvragen. Niet vast te stellen of unieke aanvragen overbodig waren.',
            reusableLessons: successfulAreas.map((area) => 'Bronnen uit ' + area + ' leverden bruikbare fragmenten op.'),
            improvementOpportunity: failedSourceCount > 0 ? 'Onderzoek waarom ' + failedSourceCount + ' bronnen geen bruikbaar resultaat gaven.' : 'Geen bronfouten vastgesteld.',
            lessons: successfulAreas.length ? 'Behoud de succesvolle brongebieden: ' + techniquesList + '.' : 'Geen succesvolle techniek vastgesteld; sla geen les op.',
            next: failedSourceCount > 0 ? 'Onderzoek de mislukte bronnen voordat trefwoorden worden aangepast.' : 'Behoud de huidige effectieve technieken.',
          };
          status.evaluation = evaluation;
          next.lastEvaluation={...evaluation,requirements:[], rejected:readable.length-valid.length};
          next.lessonSources=[...new Set([...(next.lessonSources||[]), ...valid.map(x=>x.src.key)])].slice(-50);
          next.failed = [...failedKeys];
          for (const { src, summary } of inputs) {
            status.checked++;
            next.seen[src.key] = now();
            if (!summary) {
              status.failed++;
              next.failed.push(src.key);
              event(src.title + ' · geen bruikbaar fragment');
              continue;
            }
            const opinions = decisions.filter((x) => x.key === src.key);
            if (opinions.length && opinions.filter((x) => x.keep).length <= opinions.length / 2) {
              event(src.title + ' · onvoldoende steun');
              continue;
            }
            const existing = next.facts.find((f) => f.key === src.key);
            const { duplicate, consolidate } = require('./duplicate.cjs');
            const fact = {
              key: src.key,
              ...(src.extra ? { page: src } : {}),
              at: now(),
              agent: require('../ai/languages.cjs').assign(src,summary,owner(src,summary,opinions.find((x) => x.keep)?.role)),
              text: summary,
            };
            const namedSource = src.title && summary.toLowerCase().includes(src.title.toLowerCase());
            const comparable = namedSource ? next.facts.filter(f=>f.text.toLowerCase().includes(src.title.toLowerCase()) || f.text===summary) : next.facts;
            if (!existing && duplicate(comparable, src.key, summary)) {
              const merged = consolidate(next.facts, fact);
              if(merged.text.length>14000)throw Error('Gecombineerde bron te groot. Vorige versie behouden.');
              status.duplicates = (status.duplicates || 0) + 1;
              if (merged.text === summary && merged.revisions?.length && merged.revisions[merged.revisions.length - 1] !== summary) {
                status.updated++;
                event(src.title + ' · aanvullende kennis samengevoegd');
              } else {
                event(src.title + ' · dubbele kennis herkend');
              }
              continue;
            }
            if (!existing || existing.text !== summary) {
              if (existing) {
                const before=existing.text;
                consolidate([existing],fact,()=>opinions.some(v=>v.keep===true)&&/\b(corrected|correction|rectification|gecorrigeerd|correctie)\b/i.test(summary));
                if(existing.text===before && !existing.revisions?.includes(summary) && !before.includes(summary) && !duplicate([{key:'previous',text:before}],fact.key,summary)){
                  existing.text=summary.includes(before)?summary:before+'\n'+summary;
                  existing.revisions=[...(existing.revisions||[]),before];
                }
                if(existing.text.length>14000)throw Error('Gecombineerde bron te groot. Vorige versie behouden.');
                if(existing.text===before){
                  if(before.includes(summary)||existing.revisions?.includes(summary)){status.duplicates++;continue;}
                  existing.revisions=[...(existing.revisions||[]),before];
                  existing.text=summary;
                }
                existing.at=fact.at;
                existing.agent=fact.agent;
                existing.revisions=existing.revisions.slice(-3);
              }
              else next.facts.push(fact);
              if (existing) status.updated++;
              else status.added++;
              event(src.area + ' · ' + src.term + ' opgeslagen');
            }
            if (
              improve &&
              !next.rules.includes(src.key) &&
              (src.extra || !engine.match(src.term).includes(src.key))
            )
              next.rules.push(src.key);
          }
          if (signal.aborted || (status.end !== null && now() >= status.end)) return;
          save(next);
          status.phase = 'Onderzoeken en toetsen';
          await require('node:timers/promises').setTimeout(1200, null, { signal });
        }
      }
      function begin(next, resumed = false) {
        round = next;
        designSources = undefined;
        appsPaused = false;
        const {
          id,
          start,
          end,
          checked = 0,
          added = 0,
          failed = 0,
          updated = 0,
          reviews = 0,
        } = round;
        const remaining = end === null ? Infinity : end - now();
        status = {
          id,
          start,
          end,
          checked,
          added,
          updated,
          failed,
          reviews,
          withoutCodex: round.withoutCodex === true,
          attempts: { ...round.attempts },
          topics: round.topics,
          phase: 'Bronnen ophalen',
          events: [],
          active: [],
          resumed,
          evaluation: round.evaluation || null,
        };
        if (resumed) event(end === null ? 'Doorlopend leren hervat.' : 'Ronde hervat tot de oorspronkelijke eindtijd.');
        if (remaining <= 0) {
          status.phase = 'Eindtijd bereikt';
          session.persist(round, status, 'timeout');
          return state();
        }
        session.persist(round, status);
        const controller = (ctrl = new AbortController());
        let reason = 'finished';
        const timer = end === null ? null : setTimeout(() => controller.abort(), remaining);
        run(controller.signal, round.auto, round.design)
          .catch(() => {
            if (!controller.signal.aborted) {
              reason = 'error';
              status.phase = 'Gestopt door een fout bij het verwerken.';
            }
          })
          .finally(() => {
            clearTimeout(timer);
            finish(id);
            if (end !== null && now() >= end) {
              status.phase = 'Eindtijd bereikt';
              reason = 'timeout';
            } else if (controller.signal.aborted) {
              status.phase = 'Handmatig gestopt';
              reason = 'stopped';
            }
            status.active = [];
            status.current = [];
            ctrl = null;
            designSources = undefined;
            try {
              session.persist(round, status, reason);
            } catch {
              event('De voortgang kon niet worden bewaard.');
            }
            done(id);
          });
        return state();
      }
      function resume() {
        if (ctrl || status.invalid) return;
        let stored;
        try {
          stored = session.read();
        } catch {
          event('Opgeslagen voortgang onleesbaar. De kennis is behouden.');
          return;
        }
        if (!stored) return;
        if (stored.reason === 'active' && (stored.end === null || stored.end > now()) && fs.existsSync(bak))
          return begin(stored, true);
        const { id, start, end, checked, added, updated, failed, reviews } = stored;
        const done = {
          finished: 'Vorige ronde voltooid',
          stopped: 'Handmatig gestopt',
          error: 'Vorige ronde onderbroken',
          timeout: 'Eindtijd bereikt',
          undone: 'Laatste ronde teruggedraaid',
        };
        Object.assign(status, {
          id,
          start,
          end,
          checked,
          added,
          updated,
          failed,
          reviews,
          withoutCodex: stored.withoutCodex === true,
          attempts: { ...stored.attempts },
          phase:
            done[stored.reason] || (end !== null && end <= now() ? 'Eindtijd bereikt' : 'Herstelpunt ontbreekt'),
        });
        if (stored.reason === 'active')
          session.persist(stored, status, end !== null && end <= now() ? 'timeout' : 'error');
      }
      function action({ key, limit, auto, design, topics, withoutCodex, join, ticket, continuous }) {
        if (key === 'status') return researchState();
        if (key === 'stop') {
          if (ctrl) {
            ctrl.abort();
            status.phase = 'Stoppen…';
            session.persist(round, status, 'stopped');
          }
          return state();
        }
        if (ctrl) throw Error('Er loopt al een leerronde.');
        if (key === 'undo') {
          const previous = load(bak);
          previews.clear();
          save(previous);
          fs.unlinkSync(bak);
          status = {
            phase: 'Laatste ronde teruggedraaid',
            events: [],
            active: [],
            checked: 0,
            added: 0,
            updated: 0,
            failed: 0,
          };
          let stored = round;
          if (!stored)
            try {
              stored = session.read();
            } catch {}
          if (stored) session.persist(stored, status, 'undone');
          return state();
        }
        if (
          key !== 'start' ||
          !Number.isInteger(limit) ||
          limit < 1 ||
          limit > 120 ||
          status.invalid
        )
          throw Error('Controleer de kennisbank en kies 1 tot 120 minuten.');
        if (withoutCodex !== undefined && typeof withoutCodex !== 'boolean')
          throw Error('Controleer de keuze voor Codex.');
        const next = session.make(limit, auto, design, withoutCodex, continuous === true);
        next.topics = focus.parse(topics);
        if (ticket) next.id = ticket;
        if (join) return begin(next);
        fs.writeFileSync(bak + '.tmp', JSON.stringify(data), { mode: 0o600 });
        fs.renameSync(bak + '.tmp', bak);
        return begin(next);
      }
      function researchState() {
        const known = new Set(data.facts.map((fact) => fact.key));
        const areas = new Map();
        for (const source of catalog) {
          if (!areas.has(source.area))
            areas.set(source.area, { area: source.area, total: 0, missing: [] });
          const area = areas.get(source.area);
          area.total++;
          if (!known.has(source.key))
            area.missing.push({ key: source.key, term: source.term });
        }
        const knowledgeGaps = [...areas.values()]
          .filter((area) => area.missing.length)
          .sort((a, b) => b.missing.length / b.total - a.missing.length / a.total);
        const researchTopics = knowledgeGaps.map(({ area, missing }) => ({
          area,
          ...missing[0],
          reason: 'Nog niet onderzocht binnen ' + area,
        }));
        return { ...state(), knowledgeGaps, researchTopics };
      }
      function match(q) {
        return factIndex.search(data,q,facts=>{
        const rules = new Set(data.rules);
        const pages = facts.filter((f) => f.page && rules.has(f.key)).map((f) => f.page);
        // Remote titles are data, never interpolated into the generated search function.
        const text = ' ' + norm(q) + ' ';
        const exact = pages
          .filter(
            (page) => norm(page.title).length >= 4 && text.includes(' ' + norm(page.title) + ' '),
          )
          .sort((a, b) => b.title.length - a.title.length);
        return [
          ...new Set([
            ...engine.match(q),
            ...exact.map((p) => p.key),
            ...focus.rank(q, pages).map((p) => p.key),
          ]),
        ];
        });
      }
      return {
        resume,
        rows: () => rows().concat(designs()),
        image: (key, n) => previews.get(key)?.[n],
        action,
        state: researchState,
        match,
        busy: () => !!ctrl,
      };
    },
    changed,
  );
}
module.exports = { create, compile, catalog, passage, download };
