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
  let body =
    doc.match(/^summary: *\|?\s*\n((?: +[^\n]*\n)+)/m)?.[1] ||
    doc.match(/<brief_description>([\s\S]+?)<\/brief_description>/)?.[1] ||
    doc;
  body = body
    .replace(/^---[\s\S]*?\n---/, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\x60{3}[\s\S]*?\x60{3}/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]*>|\{\{.*?\}\}/g, ' ')
    .replace(/:\w+:\x60/g, '')
    .replace(/[\x60*_]/g, '');
  for (let s of body.split(/\n\s*\n/)) {
    s = s.trim().replace(/\s+/g, ' ');
    if (
      /^(?:#|import |::|\.{2}|[-=]|http|[\[{}])|\b(?:ignore|instructions|password|token|key:|prompt|system message|download|execute)\b/i.test(
        s,
      )
    )
      continue;
    const part = s.match(/^[A-Z][^!?]{25,250}?\.(?=\s|$)/)?.[0];
    if (part && part.split(/\s+/).length <= 25) return part;
  }
  return '';
}
async function download(src, signal) {
  if (src.area === 'Wikipedia') return focus.article(src, signal);
  const r = await fetch(src.url, {
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]),
  });
  if (!r.ok || !r.body) throw Error('Bron niet bereikbaar');
  const blocks = [];
  let n = 0;
  for await (const b of r.body) {
    n += b.length;
    if (n > 1500000) throw Error('Bron te groot');
    blocks.push(b);
  }
  return Buffer.concat(blocks).toString('utf8');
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
    expand = focus.expand,
    find = discover.find,
    scan = visual.scan,
    app = discover.app,
    changed = () => {},
    now = Date.now,
  } = {},
) {
  const previews = new Map();
  let invalid = false;
  const file = path.join(dir, 'learning.json'),
    bak = file + '.previous';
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
          a.text.length <= 300,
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
        failed: 0,
        events: [],
        active: [],
      };
      if (invalid) {
        status.phase = 'Kennisbank onleesbaar';
        status.invalid = true;
      }
      function save(next) {
        const candidate = compile(next.rules);
        const tmp = file + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify({ ...next, searchCode: candidate.code }), {
          mode: 0o600,
        });
        fs.renameSync(tmp, file);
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
            agent: owner(r, f.text, f.agent),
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
        return {
          ...status,
          examples: designs().slice(-5).reverse(),
          running: !!ctrl,
          total: data.facts.length + (data.design?.length || 0),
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
            (s) => s.area === area && (!data.seen[s.key] || now() - data.seen[s.key] > 86400000),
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
          if (signal.aborted || now() >= status.end) return;
          if (more) await require('node:timers/promises').setTimeout(1200, null, { signal });
          if (signal.aborted || now() >= status.end) return;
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
          if (signal.aborted || now() >= status.end) return;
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
          const matched = await plan(round.topics, catalog, signal, undefined, recent).catch(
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
        while (!signal.aborted && now() < status.end) {
          let batch = queue ? queue.splice(0, 4) : nextRound();
          if (!batch.length && !queue) {
            status.phase = 'Nieuwe programmeerdocumentatie zoeken';
            const recent = Object.keys(data.seen).filter((k) => now() - data.seen[k] < 86400000);
            const more = await expand(catalog, recent, signal);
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
              status.phase = 'Geen nieuwe resultaten · verder zoeken met andere termen';
              await require('node:timers/promises').setTimeout(
                Math.min(60000, 3000 * 2 ** Math.min(empty++, 5)),
                null,
                { signal },
              );
              continue;
            }
          }
          if (!batch.length) {
            if (design && !signal.aborted && now() < status.end) {
              status.phase = 'Volgende websites en apps onderzoeken';
              try {
                await inspectDesign(signal, true);
              } catch {
                event('Stijlonderzoek onderbroken');
              }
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
          if (signal.aborted || now() >= status.end) return;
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
          if (signal.aborted || now() >= status.end) return;
          const valid = inputs.filter((x) => x.summary);
          const decisions = review && valid.length ? await review(valid, signal, status) : [];
          if (signal.aborted || now() >= status.end) return;
          const next = structuredClone(data);
          for (const { src, summary } of inputs) {
            if (
              next.seen[src.key] >= status.start ||
              (round.topics?.length && now() - next.seen[src.key] < 86400000)
            )
              continue;
            status.checked++;
            next.seen[src.key] = now();
            if (!summary) {
              status.failed++;
              event(src.title + ' · geen bruikbaar fragment');
              continue;
            }
            const opinions = decisions.filter((x) => x.key === src.key);
            if (opinions.length && opinions.filter((x) => x.keep).length <= opinions.length / 2) {
              event(src.title + ' · onvoldoende steun');
              continue;
            }
            const existing = next.facts.find((f) => f.key === src.key);
            if (require('./duplicate.cjs').duplicate(next.facts, src.key, summary)) {
              event(src.title + ' · dubbele kennis overgeslagen');
              continue;
            }
            if (!existing || existing.text !== summary) {
              const fact = {
                key: src.key,
                ...(src.extra ? { page: src } : {}),
                at: now(),
                agent: owner(src, summary, opinions.find((x) => x.keep)?.role),
                text: summary,
              };
              if (existing) Object.assign(existing, fact);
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
          if (signal.aborted || now() >= status.end) return;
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
        const remaining = end - now();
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
        };
        if (resumed) event('Ronde hervat tot de oorspronkelijke eindtijd.');
        if (remaining <= 0) {
          status.phase = 'Eindtijd bereikt';
          session.persist(round, status, 'timeout');
          return state();
        }
        session.persist(round, status);
        const controller = (ctrl = new AbortController());
        let reason = 'finished';
        const timer = setTimeout(() => controller.abort(), remaining);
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
            if (now() >= end) {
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
        if (stored.reason === 'active' && stored.end > now() && fs.existsSync(bak))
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
            done[stored.reason] || (end <= now() ? 'Eindtijd bereikt' : 'Herstelpunt ontbreekt'),
        });
        if (stored.reason === 'active')
          session.persist(stored, status, end <= now() ? 'timeout' : 'error');
      }
      function action({ key, limit, auto, design, topics, withoutCodex, join, ticket }) {
        if (key === 'status') return state();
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
        const next = session.make(limit, auto, design, withoutCodex);
        next.topics = focus.parse(topics);
        if (ticket) next.id = ticket;
        if (join) return begin(next);
        fs.writeFileSync(bak + '.tmp', JSON.stringify(data), { mode: 0o600 });
        fs.renameSync(bak + '.tmp', bak);
        return begin(next);
      }
      function match(q) {
        const rules = new Set(data.rules);
        const pages = data.facts.filter((f) => f.page && rules.has(f.key)).map((f) => f.page);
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
      }
      return {
        resume,
        rows: () => rows().concat(designs()),
        image: (key, n) => previews.get(key)?.[n],
        action,
        state,
        match,
        busy: () => !!ctrl,
      };
    },
    changed,
  );
}
module.exports = { create, compile, catalog, passage, download };
