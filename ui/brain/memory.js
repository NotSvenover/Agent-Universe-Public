(() => {
  // Use only observed stages. A queued advisor has not started yet.
  function chatSignal(turns, approval) {
    const active = turns
      .filter((j) => j.state === 'Bezig')
      .map((j) => ({
        ...j,
        team: (j.council?.workers || j.team).map((a) =>
          typeof roleName === 'function' ? { ...a, name: roleName(a.name) } : a,
        ),
      }));
    const agents = active.flatMap((j) => {
      const working = j.team.filter((a) => a.state === 'Bezig');
      if (working.length) return working;
      return j.team.filter((a) => a.stage === 0 && a.state === 'Wacht' && a.model === 'Universe');
    });
    const names = [...new Set(agents.map((a) => a.name).filter(Boolean))];
    const waiting = active.some((j) => j.id === approval?.job);
    const turn = active[0];
    const sources = [
      ...new Set(
        active.flatMap((j) =>
          j.team
            .filter(
              (a) =>
                a.state === 'Klaar' &&
                a.result &&
                j.team.some((b) => b.state === 'Bezig' && b.sources?.includes(a.model)),
            )
            .map((a) => a.name),
        ),
      ),
    ];
    const phase = waiting
      ? 'Wacht op je akkoord in de chat'
      : turn?.council?.phase || (names.length ? 'Antwoord maken' : 'Chat voorbereiden');
    const label = (list) =>
      list.slice(0, 3).join(' · ') + (list.length > 3 ? ' +' + (list.length - 3) : '');
    const model = agents.length === 1 && agents[0].state === 'Bezig' ? agents[0].model : '';
    const details = sources.length
      ? label(sources) + ' → ' + label(names)
      : [label(names), model].filter(Boolean).join(' · ');
    const activity=agents.filter(a=>a.activity).map(a=>a.name+' · '+a.activity);
    return { active, names, waiting, phase, details,activity };
  }

  const roundViewer = location.hash === '#live-verbeteren';
  const roleName = (name) =>
    ({
      Frontendontwikkelaar: 'Frontend',
      Backendontwikkelaar: 'Backend',
      'Roblox Studio-ontwikkelaar': 'Roblox',
      AI: 'AI-ontwikkeling',
      Database: 'Gegevensbeheer',
    })[name] || name;
  if (roundViewer) {
    document.body.classList.add('roundViewer');
    document.title = 'Live · Verbeteren — Agent Universe';
    panel(false);
  }
  const rail = document.createElement('div'),
    shell = document.createElement('div');
  rail.id = 'atlasRail';
  rail.setAttribute('role', 'navigation');
  rail.setAttribute('aria-label', 'Universe');
  shell.id = 'atlasShell';
  shell.setAttribute('aria-label', 'Interactief projectgeheugen');
  const names = {
    logo: 'M2 7V2H7M17 2H22V7M22 17V22H17M7 22H2V17 M8 8h.1M11 7h.1M14 7h.1M17 9h.1M6.5 11h.1M9.5 11h.1M12.5 10h.1M15.5 12h.1M18 13h.1M7.5 14h.1M10.5 14h.1M13 13h.1M15 16h.1M11 17h.1',
    brain: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
    newConversation: 'M3 4H21V17H9L4 21V17H3Z M12 7V14M8.5 10.5H15.5',
    projects: 'M3 6V4H10L12 6H21V20H3Z M3 9H21',
    agent: 'M5 5H19V18H5Z M9 10V13M15 10V13M9 21H15 M12 2V5 M2 9V14 M22 9V14',
    search: 'M18 10A8 8 0 1 1 2 10A8 8 0 0 1 18 10M16 16L22 22',
    add: 'M12 4V20M4 12H20',
    minus: 'M5 12H19',
    plus: 'M4 12H20M12 4V20',
    levels: 'M4 20V14H7V20ZM11 20V9H14V20ZM18 20V4H21V20Z',
    mic: 'M9 5A3 3 0 0 1 15 5V11A3 3 0 0 1 9 11ZM5 11A7 7 0 0 0 19 11M12 18V22',
    network:
      'M5 8A3 3 0 1 0 5 2A3 3 0 0 0 5 8M19 11A3 3 0 1 0 19 5A3 3 0 0 0 19 11M9 22A3 3 0 1 0 9 16A3 3 0 0 0 9 22M8 6L16 8 M17 11L11 17 M6 8L8 16',
    gear: 'M3 6H7 M11 6H21 M3 12H15 M19 12H21 M3 18H9 M13 18H21 M7 4V8H11V4Z M15 10V14H19V10Z M9 16V20H13V16Z',
    clock: 'M12 2A10 10 0 1 0 22 12 M12 6V12L16 14 M17 2L22 5 17 8Z',
    chat: 'M3 4H21V17H10L4 21V17H3ZM8 9H16 M8 12H13',
    cross: 'M5 5L19 19M5 19L19 5',
    back: 'M19 12H4 M10 5L3 12 10 19',
    center: 'M3 12H7 M17 12H21 M12 3V7 M12 17V21 M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12',
    up: 'M5 12L12 5 19 12 M12 5V20',
    down: 'M6 9L12 15 18 9',
    meter: 'M3 17A9 9 0 1 1 21 17M12 14L17 9M6 19H18',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${names[n]}"/></svg>`;
  const button = (act, txt, cls = '', attrs = '') =>
    `<button type="button" class="amBtn ${cls}" data-am="${act}" ${attrs}>${txt}</button>`;
  const tool = (act, label, n, attrs = '') =>
    button(
      act,
      icon(n) + '<span>' + label + '</span>',
      '',
      'title="' + label + '" aria-label="' + label + '" ' + attrs,
    );
  const small = (act, label, n, attrs = '') =>
    button(act, icon(n), 'amIcon', 'title="' + label + '" aria-label="' + label + '" ' + attrs);
  const nav = (act, label, n, c, aux = '') =>
    `<button class="amNav ${aux}" data-am="${act}" style="--c:${c}" title="${label}" aria-label="${label}">${icon(n)}<b></b><span>${label}</span></button>`;
  rail.innerHTML = `<button class="amLogo" data-am="brain" aria-label="Universe">${icon('logo')}<span>Universe</span></button>
 ${nav('newChat', 'Nieuwe chat', 'newConversation', '#91f3ea')}
 ${nav('projects', 'Chats & projecten', 'projects', '#91f3ea')}
 ${nav('brain', 'Brein', 'brain', '#95f8dc')}
 ${nav('find', 'Geheugen', 'search', '#a6cfff')}
 ${nav('agents', 'Agents', 'agent', '#ffc2fa')}
 ${nav('levels', 'Levels', 'levels', '#eb9dff')}
 <div class="amDivider"></div>
 ${nav('add', 'Onthouden', 'add', '#cfd2d9', 'amAux')}
 ${nav('network', 'AI-netwerk', 'network', '#cfd2d9', 'amAux')}
 ${nav('talk', 'Gesprek', 'mic', '#cfd2d9', 'amAux')}
 <div class="growSpace"></div>
 <button class="amMeter" data-am="meter" aria-label="Verbruik" title="Verbruik">${icon('meter')}<em id="amMeterText">Verbruik</em></button>
 <div id="amStatus"><i></i><span>Verbinden…</span></div>`;
  const forms = {
    brain: 'brein',
    planet: 'planeet',
    body: 'lichaam',
    hole: 'zwart gat',
    galaxy: 'galaxy',
    picture: '+ foto',
  };
  shell.innerHTML = `
  <canvas id="amField" aria-hidden="true"></canvas>
  <canvas id="amInk" tabindex="0" role="img" aria-label="Geheugen in 3D. Sleep om te draaien, scrol om in te zoomen. Gebruik de pijltjes, plus, min of Home. Alle punten zijn ook beschikbaar onder Geheugen."></canvas>
  <button hidden id="amResearchLive" data-am="learning"><i aria-hidden="true"></i><span><b></b><small></small></span><strong><span id="amBrainTotal"></span><small id="amRoundAdded"></small></strong></button>
  <div id="amChatLive" role="status" aria-atomic="true" hidden><i aria-hidden="true"></i><span><b></b><small></small><small class="liveModels" hidden></small></span></div>
  <div class="amBar">
   <button class="amHeading" data-am="brain" title="Overzicht herstellen">${icon('brain')}<span>Brein</span></button>
   <div class="spacer"></div>
   ${small('agents', 'Agents en herinneringen', 'agent', 'id="amListAll"')}
   ${tool('learning', 'Verbeteren', 'brain', 'id="amLearn"')}
   ${tool('grow', 'Bekijk groei', 'clock', 'id="amGrow" aria-pressed="false"')}
   ${tool('levels', 'Levels', 'levels')}
   ${small('settings', 'Instellingen', 'gear')}
   ${tool('dock', 'Chat', 'chat', 'id="amDock" aria-controls="sidePanel"')}
  </div>
  <div class="amLegend">
   <button class="amScope" id="amScope" data-am="scope"><span>Alle projecten</span>${icon('down')}</button>
   <div class="amTiny" style="padding:3px 0 8px" id="amGrowthCount"></div><div id="amAgents"></div>
   <div class="amLegendFoot amTiny"><div id="amCount"></div><button hidden id="amRecent" data-am="recent"></button><div id="amHint">Groter bij vaker gebruik.</div></div>
  </div>
  <div class="amTools">
   <div id="amFactor" hidden></div>
   ${small('plus', 'Inzoomen', 'plus')}${small('minus', 'Uitzoomen', 'minus')}${small('center', 'Centreren', 'center', 'id="amHome"')}
  </div>
  <div class="amFloor">
   <div class="amForms" aria-label="Vorm">${Object.entries(forms)
     .map(
       ([id, name]) =>
         `<button data-form="${id}" aria-pressed="${id === 'brain'}">${name}</button>`,
     )
     .join('')}</div>
   <form class="amAsk" id="amAsk"><input type="search" autocomplete="off" maxlength="160" placeholder="Zoek in je geheugen…" aria-label="Zoek in je geheugen" id="amQuick"><button class="amBtn amIcon" title="Zoeken" aria-label="Zoeken">${icon('search')}</button></form>
  </div>
  <div id="amPlayback" hidden><div class="amRow"><span></span><button data-am="playback" id="amPause">Pauze</button></div><input type="range" min="0" max="1000" value="0" aria-label="Groeimoment"></div>
  <div id="amEmpty" hidden></div><div id="amTip" hidden></div>
  <button id="amArrival" type="button" hidden aria-live="polite" data-am="recent"></button>
  <div id="amFlash" hidden role="status"></div>
  <div class="amSearchList" id="amMatches" hidden></div>
  <div id="amCard" class="amPanel" hidden role="region" aria-labelledby="amPanelTitle">
   <div class="amPanelTop"><button data-am="back" title="Terug" aria-label="Terug">${icon('back')}</button><div id="amPanelTitle"></div><button data-am="close" title="Sluiten" aria-label="Sluiten">${icon('cross')}</button></div>
   <div id="amContent"></div>
  </div>
  <input id="amPicture" type="file" accept="image/png,image/jpeg,image/webp" hidden>`;
  document.body.append(rail);
  $('main>section').append(shell);
  const Q = (s) => shell.querySelector(s),
    all = (s) => [...shell.querySelectorAll(s)];
  const title = Q('#amPanelTitle'),
    card = Q('#amCard'),
    box = Q('#amContent'),
    quick = Q('#amQuick'),
    matches = Q('#amMatches');
  const tooltip = Q('#amTip'),
    empty = Q('#amEmpty'),
    legend = Q('#amAgents'),
    play = Q('#amPlayback');
  const colours = {
    Jij: ['#85f8d4', 'Persoonlijk'],
    Developer: ['#83b9ff', 'Ontwikkeling'],
    Designer: ['#ffa3ea', 'Vormgeving'],
    Commander: ['#85f7b4', 'Planning'],
    Manager: ['#ff9b94', 'Oplevering'],
    Tester: ['#ffd989', 'Controles'],
    Analist: ['#e6fa86', 'Onderzoek'],
    Assistent: ['#be9eff', 'Gesprekken'],
    Reviewer: ['#82e3fb', 'Beoordeling'],
    Frontend: ['#66f280', 'Interface'],
    Backend: ['#dfa3ff', 'Server'],
    'AI-ontwikkeling': ['#84eff1', 'Modellen'],
    Beveiliging: ['#ffc28a', 'Veiligheid'],
    Roblox: ['#afafff', 'Studio'],
    Integratie: ['#ffaf50', 'Koppelingen'],
    Architect: ['#7a92ff', 'Opbouw'],
    Onderzoeker: ['#caff41', 'Bronnen'],
    Gegevensbeheer: ['#4bddcb', 'Opslag'],
    Optimalisatie: ['#ff7174', 'Prestaties'],
    Toegankelijkheid: ['#d993fe', 'Bediening'],
  };
  const shades = new Map(),
    usedShades = new Set(Object.values(colours).map((v) => v[0]));
  function palette(name) {
    if (Object.hasOwn(colours, name)) return colours[name];
    if (!shades.has(name)) {
      let h = 0;
      for (const c of name) h = (Math.imul(h, 31) + c.codePointAt(0)) >>> 0;
      let color;
      // Preserve the first hue. Try different brightness levels on collisions.
      const levels = [155, 136, 171, 120, 183, 145, 163, 128];
      for (let attempt = 0; attempt < 360 * levels.length; attempt++) {
        h = (h + 137) % 360;
        const light = levels[attempt % levels.length];
        const radius = Math.min(90, 252 - light);
        color =
          '#' +
          [0, 240, 120]
            .map((a) =>
              Math.round(light + radius * Math.cos(((h + a) * Math.PI) / 180))
                .toString(16)
                .padStart(2, '0'),
            )
            .join('');
        if (!usedShades.has(color)) break;
      }
      usedShades.add(color);
      shades.set(name, [color, name.endsWith(' Developer') ? 'Ontwikkeling' : 'Specialist']);
    }
    return shades.get(name);
  }
  const fmt = (n) => n.toLocaleString('nl-NL');
  const date = (t) =>
    new Date(t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: '2-digit' });
  const when = (t) =>
    new Date(t).toLocaleString('nl-NL', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  const confKey = 'universe.atlas.preferences';
  const seenPoints = new Set(),
    newPoints = new Set();
  let displayReady = false,
    arrivalTimer;
  let data = { rows: [], links: [], disabled: [] },
    version = 0,
    revision = '',
    view = '',
    param = '',
    historyStack = [];
  let selected = '',
    scope = '',
    role = '',
    rows = [],
    groups = [],
    keys = new Map(),
    mode = 'brain',
    growing = false,
    filter = '',
    pageSize = 40;
  let learnTimer,
    learnSerial = 0,
    researchRoles = [],
    researchInfo = '',
    lastResearch;
  let temporaryPhoto = '',
    flashTimer,
    liveNames = [],
    error = '',
    query = '',
    editing = false;
  const settings = {
    motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    labels: true,
    links: true,
  };
  try {
    Object.assign(settings, JSON.parse(localStorage.getItem(confKey) || '{}'));
  } catch {}
  const clampSize = (n) => (Number.isFinite(n) ? Math.min(1.15, Math.max(0.45, n)) : 0.82);
  settings.pointSize = clampSize(settings.pointSize);
  const scene = createAtlasScene({
    field: Q('#amField'),
    overlay: Q('#amInk'),
    pick: (item) => {
      if (growing) stopGrowth();
      if (!item) {
        if (view) close();
        else reset();
        return;
      }
      if (item.row) open('detail', item.row.key);
      else open('agent', item.id);
    },
    tip(row, x, y) {
      tooltip.hidden = !row || !card.hidden || growing;
      if (tooltip.hidden) return;
      tooltip.style.setProperty('--c', palette(row.agent)[0]);
      tooltip.innerHTML = `<b>${esc(row.agent)} · ${esc(row.type)} · ${date(row.at)}</b>${esc(excerpt(row.text, 110))}`;
      tooltip.style.left =
        Math.max(8, Math.min(x + 15, shell.clientWidth - tooltip.offsetWidth - 12)) + 'px';
      tooltip.style.top =
        Math.max(8, Math.min(y + 16, shell.clientHeight - tooltip.offsetHeight - 12)) + 'px';
    },
    progress(row, count, v, paused) {
      if (row && play.dataset.count !== String(count))
        play.querySelector('span').textContent =
          when(row.at) + '  ·  ' + fmt(count) + ' / ' + fmt(rows.length);
      play.dataset.count = count;
      play.querySelector('input').value = Math.round(v * 1000);
      if (v === 1 && !paused) stopGrowth();
    },
    zoomChanged(v) {
      Q('#amFactor').hidden = v === 1;
      Q('#amFactor').textContent = v.toFixed(1) + '×';
    },
  });
  scene.configure(settings);
  const excerpt = (s, max = 109) => {
    let t = s
      .replace(/[#*_\r\n]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return t.length > max ? t.slice(0, max - 1) + '…' : t;
  };
  const root = () => rootOf(job());
  function notify(text) {
    const el = Q('#amFlash');
    clearTimeout(flashTimer);
    el.textContent = text;
    el.hidden = false;
    flashTimer = setTimeout(() => (el.hidden = true), 3700);
  }
  function updateDock() {
    const open = document.body.classList.contains('panelOpen'),
      d = Q('#amDock'),
      s = open ? 'Inklappen' : 'Chat';
    d.setAttribute('aria-expanded', open);
    d.title = s;
    d.setAttribute('aria-label', s);
    d.querySelector('span').textContent = s;
  }
  async function saveDisplay(name, value) {
    try {
      const res = await fetch(url + '/action', {
        method: 'POST',
        body: JSON.stringify({ op: 'atlas', memory: { action: 'display', name, value } }),
      });
      if (!res.ok) throw Error();
    } catch {
      notify('Weergave alleen voor dit venster aangepast.');
    }
  }
  $('#panelSwitch').addEventListener('click', () =>
    saveDisplay('dock', document.body.classList.contains('panelOpen')),
  );
  function status() {
    const l = $('#live').textContent.replace('● ', '');
    const s = $('#amStatus');
    s.classList.toggle('offline', l.startsWith('Offline'));
    s.lastChild.textContent = l;
    const label = $('#qbadge').textContent || 'Verbruik';
    $('#amMeterText').textContent = label;
    $('#amMeterText').parentElement.title = $('#qbadge').title || label;
  }
  new MutationObserver(updateDock).observe($('#panelSwitch'), {
    attributes: true,
    attributeFilter: ['aria-expanded'],
  });
  for (const node of [$('#live'), $('#qbadge')])
    new MutationObserver(status).observe(node, {
      childList: true,
      subtree: true,
      characterData: true,
    });

  function growth(on) {
    if (on && !rows.length) return notify('Voeg eerst een herinnering toe.');
    if (on) close();
    growing = on;
    play.hidden = !on;
    scene.grow(on);
    Q('#amPause').textContent = 'Pauze';
    play.dataset.count = '';
    const b = Q('#amGrow');
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Stop groei' : 'Bekijk groei';
    b.setAttribute('aria-label', b.title);
    b.querySelector('span').textContent = b.title;
  }
  function stopGrowth() {
    growth(false);
  }
  function form(id, photo) {
    if (growing) stopGrowth();
    close(true);
    mode = id;
    scene.form(id, photo);
    all('[data-form]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.form === id));
  }
  function decorate() {
    const links = new Map(data.links.map((l) => [l.turn, l.from]));
    for (const turn of document.querySelectorAll('#dialog .turn:not(.mine)[data-turn]')) {
      const keys = links.get(turn.dataset.turn);
      let b = turn.querySelector('.amRecall');
      if (!keys) {
        b?.remove();
        continue;
      }
      if (!b) {
        b = document.createElement('button');
        b.className = 'amRecall';
        turn.append(b);
      }
      b.textContent = 'Geheugen · ' + keys.length + ' ' + (keys.length === 1 ? 'bron' : 'bronnen');
      b.onclick = () => open('sources', turn.dataset.turn);
    }
  }
  function memoryPoints(records) {
    const points = new Map();
    for (const record of records) {
      if (typeof record?.key !== 'string' || !record.key.trim() ||
          typeof record.text !== 'string' || !record.text.trim()) continue;
      const previous = points.get(record.key);
      if (!previous || (record.at ?? 0) >= (previous.at ?? 0))
        points.set(record.key, record);
    }
    return [...points.values()];
  }
  function recentChanges(incoming) {
    const born = new Set();
    for (const row of memoryPoints(incoming)) {
      if (displayReady && !row.hidden && !seenPoints.has(row.key)) {
        born.add(row.key);
        newPoints.add(row.key);
      }
      seenPoints.add(row.key);
    }
    return born;
  }
  const liveBar = Q('#amChatLive');
  let liveKey = '',
    seenTurns,
    fadeLive;
  function currentSignal() {
    return chatSignal(
      jobs.filter((j) => !scope || scope === rootOf(j)),
      routeSettings.studioChat?.approval,
    );
  }
  function showSignal(signal) {
    const { active, waiting, phase, details } = signal;
    const done =
      seenTurns &&
      jobs.find(
        (j) =>
          !j.empty &&
          j.task &&
          (!scope || scope === rootOf(j)) &&
          j.state === 'Klaar' &&
          (!seenTurns.has(j.id) || seenTurns.get(j.id) === 'Bezig'),
      );
    if (previous) seenTurns = new Map(jobs.map((j) => [j.id, j.state]));
    if (!active.length && !done) {
      if (!fadeLive) liveBar.hidden = true;
      return;
    }
    clearTimeout(fadeLive);
    fadeLive = null;
    const finished = !active.length;
    const heading = finished ? 'Antwoord klaar' : phase;
    const chapters = active[0]?.updateProgress && active[0]?.council?.steps;
    const summary = chapters
      ? chapters.filter((s) => s.state === 'Getest').length + '/' + chapters.length +
        ' hoofdstukken klaar · ' + chapters.reduce((n, s) => n + (s.tests || 0), 0) +
        ' geslaagde tests (totaal) · '
      : '';
    const text = finished
      ? [...new Set(done.team.filter((a) => a.state === 'Klaar').map((a) => a.name))].join(' · ')
      : signal.activity?.length ? signal.activity.join(' | '):details;
    const workers = active.flatMap(j => j.council?.workers || []);
    const running = workers.filter(a => a.state === 'Bezig');
    const roster = active.some(j => Array.isArray(j.council?.workers))
      ? running.length + ' bezig · ' + workers.filter(a => a.state === 'Klaar').length + ' klaar · ' +
        running.map(a => [a.name, a.model].filter(Boolean).join(' · ')).join(' / ')
      : '';
    liveBar.dataset.state = finished ? 'done' : waiting ? 'waiting' : 'busy';
    liveBar.dataset.motion = String(settings.motion);
    for (const [part, value] of [
      ['b', heading],
      ['small', summary + (text || '')],
      ['.liveModels', roster.replace(/ · $/, '')],
    ]) {
      const el = liveBar.querySelector(part);
      if (el.textContent !== value) el.textContent = value;
      el.hidden = !value;
    }
    liveBar.querySelector('.updateMeter')?.remove();
    if (active[0]?.updateProgress)
      liveBar.querySelector('span').insertAdjacentHTML('beforeend', updateMeter(active[0]));
    liveBar.hidden = false;
    if (finished)
      fadeLive = setTimeout(() => {
        fadeLive = null;
        liveBar.hidden = true;
      }, 2600);
  }
  function update(born) {
    if (scope && !rootJob(scope)) scope = '';
    if (growing) stopGrowth();
    const stored = memoryPoints(data.rows);
    rows = stored.filter(
      (r) =>
        !r.hidden &&
        (!scope || r.root === scope || (r.type === 'Bron' && !data.disabled.includes(scope))),
    );
    rows = rows.map((r) => ({ ...r, agent: roleName(r.agent) }));
    keys = new Map(stored.map((r) => [r.key, r]));
    const latest = new Map();
    const counts = new Map(),
      history = new Map();
    for (const j of jobs) {
      if (scope && scope !== rootOf(j)) continue;
      for (const worker of [...j.team, ...(j.council?.workers || [])]) {
        const a = { ...worker, name: roleName(worker.name) };
        if (a.state !== 'Klaar' || !a.name || a.model === 'Universe') continue;
        if (!history.has(a.name)) history.set(a.name, []);
        history.get(a.name).push({ project: rootOf(j), model: a.model, at: a.end || j.created });
      }
    }
    for (const row of rows) {
      counts.set(row.agent, (counts.get(row.agent) || 0) + 1);
      latest.set(row.agent, Math.max(latest.get(row.agent) || 0, Number(row.at) || 0));
    }
    const signal = currentSignal();
    showSignal(signal);
    const activeJobs = signal.active;
    for (const j of activeJobs)
      for (const a of j.team)
        if (a.model !== 'Universe' && !counts.has(a.name)) counts.set(a.name, 0);
    liveNames = [...new Set([...signal.names, ...researchRoles])];
    for (const name of liveNames) if (!counts.has(name)) counts.set(name, 0);
    for (const name of history.keys()) if (!counts.has(name)) counts.set(name, 0);
    const order = Object.keys(colours);
    groups = [...counts]
      .map(([id, count]) => ({
        id,
        count,
        work: history.get(id) || [],
        latest: latest.get(id) || 0,
        color: palette(id)[0],
        subtitle: palette(id)[1],
      }))
      .sort(
        (a, b) =>
          (order.indexOf(a.id) + 1 || 100) - (order.indexOf(b.id) + 1 || 100) || b.count - a.count,
      );
    const targets = new Map();
    for (const r of rows)
      if (r.type === 'Resultaat' && !r.intermediate && !targets.has(r.turn))
        targets.set(r.turn, r.key);
    const edges = data.links
      .map((l) => ({
        from: l.from,
        to: targets.get(l.turn),
        live: activeJobs.some((j) => j.id === l.turn),
      }))
      .filter((l) => l.to);
    // During a run, only reference actual prior memory keys and current handoffs.
    for (const j of activeJobs) {
      const parallel = [...new Set(j.team.filter((a) => a.state === 'Bezig').map((a) => a.name))];
      if (parallel.length > 1) edges.push({ team: parallel, from: [] });
      const memories = data.links.find((l) => l.turn === j.id)?.from || [];
      for (const agent of j.team.filter((a) => a.state === 'Bezig')) {
        if (memories.length) edges.push({ from: memories, target: agent.name, live: true });
        const sources = j.team
          .filter((t) => t.state === 'Klaar' && t.result && agent.sources?.includes(t.model))
          .map((t) => t.name);
        for (const id of sources) if (!counts.has(id)) counts.set(id, 0);
        if (sources.length)
          edges.push({ from: [], roles: sources, target: agent.name, live: true });
      }
    }
    if (researchRoles.length > 1) edges.push({ team: researchRoles, from: [] });
    for (const [id, count] of counts)
      if (!groups.some((g) => g.id === id))
        groups.push({ id, count, color: palette(id)[0], subtitle: palette(id)[1] });
    for (const g of groups) {
      g.work ??= [];
      g.work.sort((a, b) => b.at - a.at);
      g.label = g.work.length
        ? fmt(g.work.length) +
          (g.work.length === 1 ? ' stap' : ' stappen') +
          ' · ' +
          fmt(g.count) +
          ' in geheugen'
        : g.subtitle;
    }
    scene.update(rows, groups, edges, born);
    scene.activity(liveNames);
    scene.learning?.(lastResearch?.running ? lastResearch.start : 0);
    const recent = Q('#amRecent'),
      arrival = Q('#amArrival'),
      added = rows.filter((r) => newPoints.has(r.key));
    recent.hidden = !added.length;
    recent.textContent = '+' + fmt(added.length) + ' deze sessie';
    const fresh = born?.size ? added.filter((r) => born.has(r.key)) : [];
    if (fresh.length) {
      const last = fresh.at(-1);
      clearTimeout(arrivalTimer);
      arrival.textContent =
        fresh.length === 1
          ? 'Nieuw · ' + last.agent + ' · ' + excerpt(last.text, 44)
          : '+' + fmt(fresh.length) + ' nieuwe herinneringen · Bekijken';
      arrival.hidden = false;
      arrivalTimer = setTimeout(() => (arrival.hidden = true), 6500);
    } else if (!added.length) arrival.hidden = true;
    legend.innerHTML = groups
      .map(
        (g, i) =>
          `<button data-group="${i}" class="amAgent ${liveNames.includes(g.id) ? 'busy' : ''}" style="--c:${g.color}" aria-pressed="${role === g.id}"><i></i><span>${esc(g.id)}<small>${liveNames.includes(g.id) ? 'Actief' : g.label}</small></span><em>${g.work.length ? '' : fmt(g.count)}</em></button>`,
      )
      .join('');
    Q('#amScope span').textContent = roundViewer
      ? 'Live leerronde'
      : scope
        ? projectName(scope)
        : 'Alle gesprekken';
    Q('#amGrowthCount').textContent =
      fmt(groups.length) + ' rollen · ' + fmt(rows.length) + ' kernpunten';
    Q('#amCount').textContent =
      fmt(rows.length) + (rows.length === 1 ? ' herinnering' : ' herinneringen');
    researchTotal();
    Q('#amHint').textContent = liveNames.length
      ? liveNames.length + ' actief · stippellijn = samen · lichtspoor = overdracht'
      : 'Elk punt opent één herinnering. Klik op een icoon voor de werknemer.';
    empty.hidden = rows.length > 0 || !!view || activeJobs.length > 0;
    if (!empty.hidden && !jobs.length)
      empty.innerHTML = `<b>Welkom bij Universe</b><p>Koppel je eerste AI. Zodra je iets bewaart, verschijnt hier je eerste kennispunt.</p>${button('connect', 'AI koppelen', 'isLight')} ${button('newChat', 'Nieuwe chat')}`;
    else if (!empty.hidden)
      empty.innerHTML = `<b>Je eerste herinnering</b><p>Belangrijke informatie uit antwoorden en je eigen notities wordt hier zichtbaar.</p>${button('newChat', 'Nieuwe chat', 'isLight')} ${button('add', 'Onthoud iets')}`;
    if (param && view === 'detail' && !keys.has(param)) close();
    else if (view === 'find') results();
    else if (view && !editing) renderCard(true);
    if (quick.value) quickResults();
    decorate();
  }
  async function refresh(force = false) {
    // The full library request may still be in flight when the next chat stage starts.
    const signal = currentSignal();
    const key = JSON.stringify([
      scope,
      signal.waiting,
      signal.active.map((j) => [
        j.id,
        j.council?.phase,
        j.updateProgress,
        (j.council?.workers || j.team).map((a) => [a.name, a.state, a.model, a.sources]),
      ]),
    ]);
    if (key !== liveKey) {
      liveKey = key;
      update();
    }
    const next = JSON.stringify([
      routeSettings.atlasRevision,
      jobs.map((j) => [
        j.id,
        j.title,
        j.state,
        j.task.length,
        j.team.map((a) => [a.state, a.result?.length, a.end]),
      ]),
    ]);
    if (!force && (next === revision || next === refresh.pending)) {
      decorate();
      return;
    }
    const v = ++version;
    refresh.pending = next;
    try {
      const prior = data;
      let d;
      try {
        const res = await fetch(
          url + '/atlas',
          prior.libraryVersion ? { headers: { 'X-Library-Version': prior.libraryVersion } } : {},
        );
        if (!res.ok) throw Error('Start Universe opnieuw om het geheugen te laden.');
        d = await res.json();
      } finally {
        if (v === version) refresh.pending = undefined;
      }
      if (v !== version) return;
      if (d.libraryFlags) {
        const flags = new Map(
          d.libraryFlags.map(([key, hidden, pinned, used]) => [key, { hidden, pinned, used }]),
        );
        for (const row of prior.rows)
          if (row.library)
            d.rows.push({
              ...row,
              ...(flags.get(row.key) || { hidden: false, pinned: false, used: 0 }),
            });
        d.rows.sort((a, b) => a.at - b.at);
      }
      const born = recentChanges(d.rows);
      data = d;
      scores = new Map((d.scores || []).map(s => [s.id,s]));
      revision = next;
      error = '';
      if (!displayReady) {
        displayReady = true;
        for (const name of ['motion', 'links', 'labels'])
          if (typeof d.prefs?.[name] === 'boolean') settings[name] = d.prefs[name];
        scene.configure(settings);
        if (typeof d.prefs?.dock === 'boolean' && !localStorage.getItem('universe.chatDock'))
          panel(d.prefs.dock);
      }
      if (d.libraryError) notify(d.libraryError);
      if (d.error) notify('Notities zijn onleesbaar. Je gesprekken blijven beschikbaar.');
      update(born);
    } catch (e) {
      if (v === version) {
        error = e.message;
        empty.hidden = false;
        empty.innerHTML = `<b>Geheugen niet geladen</b><p>${esc(error)}</p>${button('reload', 'Opnieuw laden')}`;
      }
    }
  }
  async function mutate(action, row, options = {}, task) {
    const memory = { action, ...options };
    const res = await fetch(url + '/action', {
      method: 'POST',
      body: JSON.stringify({ op: 'atlas', id: row.root, key: row.key, task, memory }),
    });
    const key = await res.json();
    if (!res.ok) throw Error(key);
    await refresh(true);
    return key;
  }
  function norm(value) {
    return value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
  }
  function search(s, list = rows) {
    const q = norm(s.trim()).split(/\s+/).filter(Boolean);
    const rank = [];
    for (const r of list) {
      const text = norm(
        r.text +
          ' ' +
          r.agent +
          ' ' +
          r.type +
          ' ' +
          projectName(r.root) +
          (r.library ? ' roblox ' + r.model + ' ' + r.tags : ''),
      );
      if (!q.every((w) => text.includes(w))) continue;
      const score =
        Number(r.pinned) * 4 +
        Number(text.startsWith(q.join(' '))) * 2 +
        Number(r.note || 0) +
        Number(r.review === 'good');
      rank.push({ r, score });
    }
    return rank.sort((a, b) => b.score - a.score || b.r.at - a.r.at).map((item) => item.r);
  }
  function list(records, num = pageSize, none = 'Geen herinneringen gevonden.') {
    if (!records.length) return `<p>${none}</p>`;
    return `<div class="amList">${records
      .slice(0, num)
      .map(
        (r) =>
          `<button data-point="${r.key}" style="--c:${palette(r.agent)[0]}"><b><span>${r.pinned ? '★ ' : ''}${esc(r.agent)} · ${r.type}</span><i>${date(r.at)}</i></b><span class="amExcerpt">${esc(excerpt(r.text, 155))}</span><div class="amTiny">${esc(r.library ? 'Roblox · ' + r.topic : projectName(r.root))}${r.used ? ' · ' + r.used + '× gebruikt' : ''}</div></button>`,
      )
      .join('')}</div>`;
  }
  function quickResults() {
    const s = quick.value.trim();
    if (!s) {
      matches.hidden = true;
      scene.filter(role, null);
      return;
    }
    const found = search(s);
    matches.innerHTML =
      list(found, 4) + button('moreResults', 'Alle resultaten (' + fmt(found.length) + ')');
    matches.hidden = false;
    scene.filter('', new Set(found.map((r) => r.key)));
  }

  function reset(keepPose = false) {
    selected = role = '';
    scene.focus('');
    scene.filter('', null);
    if (!keepPose) scene.home();
    all('[data-group]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    quick.value = '';
    matches.hidden = tooltip.hidden = true;
  }
  function close(keepPose = false) {
    card.hidden = true;
    view = param = '';
    historyStack = [];
    editing = false;
    box.replaceChildren();
    temporaryPhoto = '';
    empty.hidden = rows.length > 0;
    reset(keepPose === true);
    markNav();
  }
  const learningTab = 'universe.learning.open';
  function markNav() {
    if (view === 'learning') sessionStorage.setItem(learningTab, 'true');
    else sessionStorage.removeItem(learningTab);
    Q('#amResearchLive').hidden = !researchInfo || view === 'learning';
    const current =
      { detail: 'find', sources: 'find', agent: 'agents', level: 'levels', form: 'add' }[view] ||
      view ||
      'brain';
    for (const b of rail.querySelectorAll('.amNav')) {
      if (b.dataset.am === current) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
  }
  function open(name, value = '', push = true) {
    if (growing) stopGrowth();
    if (view && push && !(view === name && param === value) && !editing) {
      historyStack.push({ view, param, query, filter, pageSize, scroll: box.scrollTop });
      if (historyStack.length > 12) historyStack.shift();
    }
    if (name !== 'form' && name !== 'photo') temporaryPhoto = '';
    if (!['find', 'test'].includes(name)) query = filter = '';
    view = name;
    param = value;
    pageSize = 40;
    editing = name === 'form' || name === 'test';
    card.hidden = false;
    tooltip.hidden = matches.hidden = empty.hidden = true;
    quick.value = '';
    box.scrollTop = 0;
    drawer(false);
    markNav();
    renderCard();
  }
  function back() {
    const state = historyStack.pop();
    if (!state) return close();
    query = state.query;
    filter = state.filter;
    open(state.view, state.param, false);
    pageSize = state.pageSize;
    if (pageSize > 40) renderCard(true);
    box.scrollTop = state.scroll;
  }
  function results() {
    const source =
      filter === 'hidden'
        ? data.rows.filter(
            (r) => r.hidden && (!scope || scope === r.root || r.root === '@knowledge'),
          )
        : rows.filter(
            (r) =>
              !filter ||
              (filter === 'recent'
                ? newPoints.has(r.key)
                : filter === 'roblox'
                  ? r.library === 'roblox'
                  : filter === 'pins'
                    ? r.pinned
                    : filter === 'notes'
                      ? r.note
                      : filter === 'used'
                        ? r.used
                        : filter === 'good'
                          ? r.review === 'good'
                          : true),
          );
    const found = search(query, source);
    Q('#amResults').innerHTML =
      `<div class="amTiny">${fmt(found.length)} resultaten</div>` +
      list(found) +
      (found.length > pageSize ? button('more', 'Meer laden') : '');
    scene.filter('', query || filter ? new Set(found.map((r) => r.key)) : null);
  }
  let scores = new Map();
  function levelData(id) {
    const items = rows.filter((r) => r.agent === id && r.type === 'Resultaat');
    const sources = [...new Map(items.map((r) => [r.source, r])).values()];
    const good = sources.filter((r) => r.review === 'good').sort((a, b) => b.at - a.at);
    const fix = sources.filter((r) => r.review === 'fix');
    return { items, sources, good, fix, ...scoreOf(id) };
  }
  function scoreOf(id) {
    return scores.get(id) || { xp: 0, level: 0, floor: 0, next: 20, points: {} };
  }
  function levelBar(d) {
    const progress = d.xp - d.floor, target = d.next - d.floor;
    return `<div class="amTiny">${fmt(d.xp)} XP · nog ${fmt(d.next - d.xp)} tot level ${d.level + 1}</div>
      <span class="amLevel" role="progressbar" aria-label="XP binnen level ${d.level}" aria-valuenow="${progress}" aria-valuemin="0" aria-valuemax="${target}"><i style="width:${progress / target * 100}%"></i></span>`;
  }
  function breakdown(d) {
    const categories = {knowledge:'Nieuwe kennis',tasks:'Opdrachten',repairs:'Herstelde fouten',tests:'Tests',reuse:'Kennis hergebruikt',approvals:'Goedkeuringen'};
    return levelBar(d) + '<div class="amReview">' + Object.entries(categories).map(([key,label]) =>
      '<div><b>' + fmt(d.points[key] || 0) + ' XP</b>' + label + '</div>').join('') + '</div>';
  }
  function groupList(levels) {
    const items = levels
      ? [...new Set([...scores.keys(), ...groups.map(g=>g.id)])].filter(id=>id !== 'Jij' && id !== 'Universe')
        .sort((a,b)=>scoreOf(b).xp-scoreOf(a).xp || a.localeCompare(b))
      : groups;
    return '<div class="amList">' + (items.map((g,i) => {
      if (!levels) return `<button data-group="${i}" data-detail="agent" style="--c:${g.color}"><b><span>${esc(g.id)}</span><i>${fmt(g.work.length || g.count)}</i></b><div class="amTiny">${esc(g.label || g.subtitle)}</div></button>`;
      const d = scoreOf(g);
      return `<button data-xp="${encodeURIComponent(g)}" style="--c:${palette(g)[0]}"><b><span>${esc(g)}</span><i>Level ${d.level}</i></b>${levelBar(d)}</button>`;
    }).join('') || '<p>Nog geen afgerond werk in deze weergave.</p>') + '</div>';
  }
  const check = (name, label, on) =>
    `<label class="amCheck"><input type="checkbox" data-pref="${name}" ${on ? 'checked' : ''}>${label}</label>`;
  const option = (id, label) => `<option value="${id}">${esc(label)}</option>`;
  const roots = () => jobs.filter((j) => !j.rootId);
  const projectSelect = (r) =>
    `<label class="amTiny">Project<select id="amFor">${roots()
      .map((j, i) => option(i, projectName(j.id)))
      .join('')}</select></label>`;
  const projectFromInput = () => roots()[Number(Q('#amFor')?.value)]?.id;
  function renderSettings() {
    title.textContent = 'Instellingen';
    box.innerHTML = `<h3>Weergave</h3>${check('motion', 'Beweging', settings.motion)}${check('labels', 'Namen en labels', settings.labels)}${check('links', 'Verbindingen', settings.links)}
   <label class="amWeight" for="amSize">Puntdikte <output for="amSize" id="amWeight">${Math.round(settings.pointSize * 100)}%</output><input id="amSize" type="range" min="45" max="115" step="1" value="${Math.round(settings.pointSize * 100)}"></label>
   <div class="amSub"><h3>Projectgeheugen</h3>
   ${jobs.length ? projectSelect() + check('enabled', 'Oude context meegeven', true) : '<p>Maak eerst een project.</p>'}
   <p>Universe kiest lokaal maximaal drie kernpunten per eindantwoord. Je vragen komen niet in het brein. Voor een vervolgvraag mogen de gekozen modellen de laatste drie afgeronde berichten met hun antwoorden uit hetzelfde project kort teruglezen. Relevante oudere kernpunten gaan alleen mee als dit geheugen aanstaat.</p>
   <p>Een vastgezette notitie krijgt voorrang. Afbeeldingen in het geheugen blijven lokaal. Alleen hun beschrijving kan meegaan.</p></div>
   <div class="amSub"><h3>Zo werkt het brein</h3><p>Een helder punt opent een kernpunt of een eigen notitie. Maximaal twee concrete bevindingen van andere agents kunnen erbij komen. Gewone vragen blijven buiten het geheugen. Alleen echte herinneringen vormen het model. Een nieuwe herinnering licht vier seconden op. Je vindt alle nieuwe punten via Geheugen → Nieuw sinds openen. Grotere punten zijn vaker als context meegestuurd of staan vast.</p>
   <p>Sleep om te draaien. Zoom met je muiswiel of met twee vingers. Na het inzoomen kun je het beeld verschuiven. Met Home ga je terug.</p>
   </div>`;
    if (Q('#amFor')) {
      const select = Q('#amFor');
      select.selectedIndex = Math.max(
        0,
        roots().findIndex((j) => j.id === (param || scope || root())),
      );
      select.onchange = () => {
        param = projectFromInput();
        Q('[data-pref=enabled]').checked = !data.disabled.includes(param);
      };
      select.onchange();
    }
  }
  function renderForm() {
    const r = keys.get(param),
      pic = temporaryPhoto || r?.photo;
    title.textContent = r ? 'Notitie bewerken' : pic ? 'Foto onthouden' : 'Iets onthouden';
    box.innerHTML = `<form id="amRemember">
   ${r ? `<div class="amTiny">${esc(projectName(r.root))} · ${r.type}</div>` : projectSelect()}
   ${!r && !pic ? '<label class="amTiny">Soort<select id="amType"><option>Feit</option><option>Voorkeur</option><option>Afspraak</option><option>Idee</option></select></label>' : ''}
   ${pic ? '<canvas class="amPhoto" id="amThumbnail" width="300" height="160"></canvas>' : ''}
   <label class="amTiny">${pic ? 'Wat wil je later over deze foto terugvinden?' : 'Wat wil je onthouden?'}<textarea id="amText" maxlength="1600" required placeholder="${pic ? 'Bijvoorbeeld het ontwerp voor mijn logo' : 'Bijvoorbeeld “Zet de ondertitels in het geel.”'}"></textarea></label>
   ${!r ? check('pin', 'Vastzetten in dit project', false) : ''}
   <div class="amRow"><button class="amBtn isLight" type="submit">Opslaan</button>${button('back', 'Annuleren')}</div>
   <p>Deze notitie blijft op dit apparaat. Als projectgeheugen aanstaat, kan de tekst als context worden gebruikt.</p><p>Tip: typ <b>/onthoud</b> met een feit in de chat om het direct op te slaan.</p></form>`;
    if (!r)
      Q('#amFor').selectedIndex = Math.max(
        0,
        roots().findIndex((j) => j.id === (scope || root())),
      );
    Q('#amText').value = r?.text || '';
    Q('#amText').focus();
    if (pic) showThumb(Q('#amThumbnail'), r?.key);
    Q('#amRemember').onsubmit = async (e) => {
      e.preventDefault();
      const task = Q('#amText').value.trim(),
        button = e.target.querySelector('button');
      if (!task) return;
      button.disabled = true;
      try {
        const type = pic ? 'Afbeelding' : Q('#amType')?.value;
        const id = r?.root || projectFromInput();
        const key = await mutate(
          r ? 'edit' : 'add',
          r || { root: id },
          { type, pin: Q('[data-pref=pin]')?.checked, photo: r ? undefined : temporaryPhoto },
          task,
        );
        if (scope && scope !== id) {
          scope = id;
          update();
        }
        open('detail', key, false);
        notify('Opgeslagen in ' + projectName(id));
      } catch (e) {
        notify(e.message);
        button.disabled = false;
      }
    };
  }
  function renderDetail() {
    const r = keys.get(param);
    if (!r) return close();
    title.textContent = r.type;
    const level = r.type === 'Resultaat',
      group = rows.filter((item) => item.turn && item.turn === r.turn && item.key !== r.key);
    const use = data.links
      .filter((l) => l.from.includes(r.key))
      .map((l) => rows.find((t) => t.turn === l.turn))
      .filter(Boolean);
    const sources =
      data.links
        .find((l) => l.turn === r.turn)
        ?.from.map((k) => keys.get(k))
        .filter(Boolean) || [];
    if (r.library === 'roblox') {
      const [heading, ...facts] = r.text.split('\n');
      title.textContent = 'Roblox · ' + r.agent;
      box.innerHTML = `<div class="amTiny">${esc(r.topic)} · ${esc(when(r.at))}</div><h3>${esc(heading)}</h3>
    <ul class="amLibraryFacts">${facts.map((s) => '<li>' + esc(s) + '</li>').join('')}</ul>
    <div class="amRow">${!r.hidden ? button('pin', r.pinned ? 'Losmaken' : 'Vastzetten') : ''}${button('hide', r.hidden ? 'Terugzetten' : 'Uit het brein halen')}</div>
    <div class="amSub"><a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">Origineel op GitHub ↗</a>
    <p>Lokaal bewerkte selectie uit LihFolk Vault V2 · © 2026 LihFolk · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>.</p>
    ${r.also?.length ? '<p>Met informatie uit ' + esc(r.also.join(' en ')) + '.</p>' : ''}
    <p>Controleer actuele limieten en API’s bij Roblox. Bij een relevante vraag kan een kort fragment naar de gekozen AI gaan.</p></div>`;
      return;
    }
    if (r.type === 'Bron') {
      box.innerHTML =
        '<h3>' +
        esc(r.model) +
        '</h3><p>' +
        esc(r.text) +
        '</p>' +
        designPreview(r) +
        '<p>' +
        esc(r.agent) +
        ' · ' +
        esc(when(r.at)) +
        '</p><a href="' +
        esc(r.link) +
        '" rel="noopener noreferrer" target="_blank">Bron openen ↗</a><div class="amRow">' +
        button('hide', r.hidden ? 'Terugzetten' : 'Uit het brein halen') +
        '</div>';
      return;
    }
    box.innerHTML = `<div class="amMeta" style="--c:${palette(r.agent)[0]}"><i class="amDot"></i>${esc(r.agent)}${r.pinned ? ' ★' : ''}</div>
   <div class="amTiny">${esc(projectName(r.root))} · ${when(r.at)}</div>
   ${r.model ? `<div class="amTiny">${esc(r.model)}</div>` : ''}
   ${r.type === 'Update' ? '<div class="amTiny">' + (r.byTopic ? 'Ingedeeld op vakgebied' : 'Bijdrage van ' + esc(r.agent)) + (r.contributors?.length ? ' · Team ' + esc(r.contributors.join(', ')) : '') + '</div>' : ''}
   ${r.photo ? `<img class="amPhoto" src="${url}/atlas/image/${r.key}" alt="Eigen afbeelding">${button('shape', 'Gebruik als vorm')}` : ''}
   <div class="amProse">${esc(r.text)}</div>
   ${
     r.hidden
       ? `<p>Uit het brein gehaald. De bron is behouden.</p>${button('hide', 'Terugzetten')}`
       : `<div class="amRow">${button('pin', r.pinned ? 'Losmaken' : 'Vastzetten')}${button('ask', 'Vraag in chat')}${r.photo?'':button('share',r.shared?'Delen met andere chats stoppen':'Delen met AI’s in alle chats')}${r.turn ? button('source', 'Open gesprek') : button('edit', 'Bewerken')}</div>
     ${
       level
         ? `<div class="amSub"><h3>Beoordeel dit resultaat</h3><p>Je beoordeling geldt voor de hele bijdrage van ${esc(r.agent)}. Klik opnieuw om haar in te trekken.</p>
     <div class="amRow">${button('good', 'Goedgekeurd', '', 'aria-pressed="' + (r.review === 'good') + '"')}${button('fix', 'Moet beter', '', 'aria-pressed="' + (r.review === 'fix') + '"')}</div>
     ${r.review ? `<div class="amResultMark">${r.review === 'good' ? 'Goedkeuring telt één keer mee voor 20 XP.' : 'Deze bijdrage gaat niet mee in het extra geheugen.'}</div>` : ''}</div>`
         : ''
     }
     ${group.length ? `<h3>Uit hetzelfde antwoord</h3>${list(group, 5)}` : ''}
     ${sources.length ? `<h3>Meegegeven context</h3>${list(sources, 4)}` : ''}
     ${use.length ? `<h3>Gebruikt bij ${use.length} ${use.length === 1 ? 'vraag' : 'vragen'}</h3>${list(use, 6)}` : ''}
     <div class="amSub">${r.note ? button('delete', 'Notitie verwijderen', 'amDanger') : button('hide', 'Uit het brein halen')}<p>${r.note ? 'Verwijdert je eigen notitie van dit apparaat.' : 'Hiermee verberg je dit fragment en sluit je het uit van extra geheugen. Het gesprek blijft staan.'}</p></div>`
   }`;
  }

  function researchTotal() {
    const total = scope ? data.rows.filter((r) => !r.hidden).length : rows.length;
    const label = displayReady
      ? fmt(total) + (roundViewer ? ' in dit venster' : ' in je brein')
      : 'Laden…';
    Q('#amBrainTotal').textContent = label;
    if (Q('#learnBrainTotal')) Q('#learnBrainTotal').textContent = label;
  }
  function showResearch(d) {
    const prior = lastResearch;
    lastResearch = d;
    const before = researchRoles.join('|'),
      was = !!researchInfo;
    const names = d.active || [];
    researchRoles = d.running ? [...new Set(names.map((s) => s.split(' · ')[0]))] : [];
    researchInfo = d.running ? [d.phase, ...names, ...(d.current || [])].join(' · ') : '';
    const bar = Q('#amResearchLive');
    bar.hidden = !d.running || view === 'learning';
    bar.title = researchInfo;
    Q('#amLearn').dataset.running = String(!!d.running);
    if (d.running) {
      const detail = names[0] || d.current?.[0] || d.events?.[0] || 'Kennis verwerken';
      bar.querySelector('b').textContent = (d.end === null ? 'Doorlopend · ' : 'Live · ') + d.phase;
      bar.querySelector('small').textContent = (d.withoutCodex ? 'Zonder Codex · ' : '') + detail;
      Q('#amRoundAdded').textContent = '+' + fmt(d.added) + ' deze ronde';
      bar.style.setProperty(
        '--elapsed',
        Math.max(0, Math.min(100, ((Date.now() - d.start) * 100) / (d.end - d.start))) + '%',
      );
      bar.title = researchInfo + ' · ' + d.checked + ' gecontroleerd · Open Verbeteren';
    }
    if (before !== researchRoles.join('|') || was !== !!d.running || prior?.id !== d.id) update();
    if (was && !d.running) refresh(true);
  }
  function designPreview(r) {
    const palette = r.views?.[0]?.palette || r.palette || [];
    const colours = palette
      .filter((c) => /^#[0-9a-f]{6}$/i.test(c))
      .map(
        (c) =>
          '<span style="display:inline-block;width:25px;height:20px;margin-right:4px;border:1px solid #777;border-radius:4px;background:' +
          c +
          '" title="' +
          c +
          '"></span>',
      )
      .join('');
    const images = r.preview
      ? '<div style="display:grid;grid-template-columns:3fr 1fr;gap:8px;margin:12px 0">' +
        ['Desktop', 'Mobiel']
          .map(
            (name, i) =>
              '<a target="_blank" rel="noopener" href="' +
              url +
              '/design/' +
              r.key +
              '/' +
              i +
              '"><img style="width:100%" alt="' +
              name +
              '" src="' +
              url +
              '/design/' +
              r.key +
              '/' +
              i +
              '"><small>' +
              name +
              '</small></a>',
          )
          .join('') +
        '</div>'
      : '';
    const files = (r.files || [])
      .map(
        (f) =>
          '<a target="_blank" rel="noopener noreferrer" href="' +
          esc(f) +
          '">' +
          esc(f.split('/').pop()) +
          ' ↗</a>',
      )
      .join(' · ');
    return images + '<div>' + colours + '</div>' + files;
  }
  function learningPanel() {
    title.textContent = 'Universe verbeteren';
    if (Q('#learnLive')) return;
    box.innerHTML =
      '<p id="learnIntro"></p>' +
      '<div id="learnSetup"><label for="learnTopics">Onderwerpen <span class="amTiny">· optioneel</span></label>' +
      '<input id="learnTopics" type="text" autocomplete="off" maxlength="240" placeholder="Roblox pathfinding, CSS Grid" aria-describedby="learnTopicHint">' +
      '<p id="learnTopicHint">Maximaal 6, gescheiden door komma’s. Gebruik openbare trefwoorden. Wikipedia kan je zoekterm ontvangen.</p>' +
      '<div id="learnTags" aria-live="polite" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px"></div>' +
      '<label class="amCheck"><input id="learnContinuous" type="checkbox">Leren tot ik stop</label>' +
      '<small id="learnContinuousInfo" hidden>Hervat bij opnieuw openen. Stop de ronde vóór een update. De AI-limieten blijven gelden.</small>' +
      '<label>Maximale duur in minuten<input id="learnMinutes" type="number" min="1" max="120" step="1" value="10"></label>' +
      '<label class="amCheck"><input id="learnDesign" type="checkbox" checked>Websiteontwerp en appcode eerst</label><p>Vergelijk desktop en mobiel in Edge zonder aanmelding. Voor zichtbare stijlen worden openbare pagina’s en bestanden geladen. De laatste zes voorbeelden blijven tijdelijk zichtbaar.</p>' +
      '<label class="amCheck"><input id="learnWithoutCodex" type="checkbox" disabled>Deze ronde zonder Codex</label>' +
      '<label class="amCheck"><input id="learnImprove" type="checkbox" checked>Zoekcode verbeteren en testen</label>' +
      '<p>De zoekregels en lokale kennis worden bijgewerkt. Verbonden AI’s beoordelen openbare fragmenten binnen hun limieten. Modellen van dezelfde aanbieder wisselen elkaar af.</p></div>' +
      '<div id="learnRounds"></div><div id="learnBudget" class="amSub"></div>' +
      '<div id="learnLive" role="status">Status ophalen…</div><div class="amRow">' +
      button('researchStart', 'Start ronde', 'isLight', 'disabled') +
      button('researchStop', 'Alles stoppen', '', 'hidden') +
      button('researchUndo', 'Laatste groep terugdraaien', '', 'hidden') +
      '</div><div id="learnEvents"></div>';
    const topics = Q('#learnTopics'),
      design = Q('#learnDesign');
    Q('#learnContinuous').onchange = () => {
      const active = Q('#learnContinuous').checked;
      Q('#learnMinutes').disabled = active;
      Q('#learnContinuousInfo').hidden = !active;
      if (active) Q('#learnWithoutCodex').checked = true;
      if (lastResearch) showReviewBudget(lastResearch);
    };
    Q('#learnWithoutCodex').onchange = () => {
      if (lastResearch) showReviewBudget(lastResearch);
    };
    topics.oninput = () => {
      const focused = !!topics.value.trim();
      const parts = topics.value
        .split(/[,;]+/)
        .map((x) => x.trim())
        .filter(Boolean);
      Q('#learnTags').innerHTML = parts
        .slice(0, 6)
        .map(
          (x) =>
            '<span style="font-size:11px;color:#99f8d7;border:1px solid #214e40;background:#10241e;border-radius:5px;padding:4px 7px;overflow-wrap:anywhere">' +
            esc(x) +
            '</span>',
        )
        .join('');
      topics.setCustomValidity(parts.length > 6 ? 'Kies maximaal zes onderwerpen.' : '');
      design.disabled = focused;
      design.closest('label').hidden = focused;
      design.closest('label').nextElementSibling.hidden = focused;
    };
    learningRequest('status');
  }
  function showReviewBudget(d) {
    const node = Q('#learnBudget'),
      q = d.codex;
    if (!node || !q) return;
    const exclude = Q('#learnWithoutCodex');
    exclude.disabled = !d.canExcludeCodex || d.external;
    const without = exclude.checked;
    if (without) {
      const content =
        '<b>Zonder Codex</b><p>Alleen de andere beschikbare AI’s beoordelen bronnen. Dit geldt tot het einde van deze ronde, ook bij hervatten.</p>';
      if (node.dataset.message !== content) {
        node.innerHTML = content;
        node.dataset.message = content;
      }
      node.dataset.day = '';
      node.dataset.round = '';
      Q('[data-am="researchStart"]').textContent = 'Start zonder Codex';
      return;
    }
    const label = q.off
      ? 'Codex uit voor dit team'
      : q.once
        ? 'Extra Codex toegestaan voor deze ronde'
        : q.hold
          ? 'Codex gepauzeerd'
          : 'Codex binnen dagbudget';
    const amount = Number.isFinite(q.used)
      ? ' · ' +
        q.used.toLocaleString('nl-NL') +
        ' / ' +
        q.limit.toLocaleString('nl-NL') +
        ' procentpunt'
      : '';
    const detail = q.day
      ? 'De andere AI’s kunnen doorgaan. Geef alleen voor deze ronde extra ruimte als je meer wilt gebruiken. Je reserve blijft beschermd.'
      : q.hold
        ? q.reason
        : '';
    const content =
      '<b>' +
      esc(label + amount) +
      '</b>' +
      (Number.isFinite(q.used) ? '<p>' + esc(dayBreakdown(q)) + '</p>' : '') +
      (detail ? '<p>' + esc(detail) + '</p>' : '') +
      (q.day && !d.running
        ? button(
            'researchExtra',
            d.running ? 'Extra Codex voor deze ronde' : 'Start ronde met extra Codex',
          )
        : '');
    if (node.dataset.message !== content) {
      node.innerHTML = content;
      node.dataset.message = content;
    }
    node.dataset.day = q.day || '';
    node.dataset.round = d.running ? d.id : '';
    Q('[data-am="researchStart"]').textContent = q.day ? 'Start zonder Codex' : 'Start ronde';
  }
  async function learningRequest(key, codexOnce, id) {
    const serial = ++learnSerial;
    clearTimeout(learnTimer);
    const target = Q('#learnLive');
    if (!target && key !== 'status') return;
    const limit = Q('#learnContinuous')?.checked ? 120 : Number(Q('#learnMinutes')?.value),
      auto = Q('#learnImprove')?.checked;
    const buttons = Array.from(box.querySelectorAll('[data-am^=research]'));
    if (key !== 'status') buttons.forEach((b) => (b.disabled = true));
    try {
      const res = await fetch(url + '/action', {
        method: 'POST',
        keepalive: key !== 'status',
        body: JSON.stringify({
          op: 'learning',
          key,
          limit,
          auto,
          id,
          codexOnce,
          items: ['start', 'enqueue'].includes(key)
            ? {
                continuous: Q('#learnContinuous')?.checked === true,
                withoutCodex: Q('#learnWithoutCodex')?.checked === true,
                design: Q('#learnDesign')?.checked,
                topics: Q('#learnTopics')?.value.trim(),
              }
            : undefined,
        }),
      });
      const d = await res.json();
      if (serial !== learnSerial) return;
      if (!res.ok || !d?.phase)
        throw Error(typeof d === 'string' ? d : 'Nog geen verbinding met Verbeteren.');
      showResearch(d);
      learnTimer = setTimeout(() => learningRequest('status'), d.running ? 1000 : 12000);
      if (view !== 'learning' || !target?.isConnected) return;
      const left = Math.max(0, Math.ceil((d.end - Date.now()) / 1000));
      const until = d.end
        ? new Date(d.end).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })
        : '';
      Q('#learnIntro').textContent =
        d.transferWarning ||
        (!d.running && d.topics?.length && !d.checked && d.discovered !== undefined
          ? d.phase
          : '') ||
        (roundViewer
          ? 'Livevenster van deze ronde. Gebruik je gewone venster voor gesprekken.'
          : d.external
            ? 'Nieuwe bronnen verschijnen direct in je brein en zijn bruikbaar in je gesprekken.'
            : d.running
              ? 'Je kunt dit paneel sluiten en de ronde in het brein volgen.'
              : 'Kies wat Universe deze ronde leert. Laat het veld leeg voor algemeen onderzoek.');
      Q('#learnSetup').hidden = !!d.external || roundViewer;
      if (d.startedId) {
        Q('#learnTopics').value = '';
        Q('#learnTopics').oninput();
      }
      showReviewBudget(d);
      const startButton = Q('[data-am="researchStart"]');
      startButton.hidden = !!d.external || roundViewer;
      if (d.running)
        startButton.textContent =
          d.rounds?.length >= d.capacity ? 'In wachtrij zetten' : 'Nog een ronde starten';
      const list = Q('#learnRounds');
      const entries = [...(d.rounds || []), ...(d.waiting || [])];
      const cards = entries
        .map((r, i) => {
          const live = i < d.rounds.length;
          const name = (live ? r.topics?.join(', ') : r.topics) || 'Algemeen';
          return (
            '<div class="amSub"><b>' +
            esc(
              (live ? 'Ronde ' + (i + 1) : 'Wachtrij ' + (i + 1 - d.rounds.length)) + ' · ' + name,
            ) +
            '</b><p>' +
            esc(
              live
                ? [r.end === null ? 'Tot je stopt · ' + r.phase : r.phase, r.checked + ' bekeken', '+' + r.added, ...(r.active || [])].join(' · ')
                : r.continuous ? 'Tot je stopt' : r.limit + ' minuten',
            ) +
            '</p><div class="amRow">' +
            (r.withoutCodex
              ? 'Zonder Codex'
              : r.codex?.once
                ? 'Extra Codex toegestaan'
                : r.codex?.day
                  ? '<button type="button" data-permit="' +
                    esc(r.id) +
                    '">Extra Codex voor deze ronde</button>'
                  : 'Binnen dagbudget') +
            ' <button type="button" data-halt="' +
            esc(r.id) +
            '">' +
            (live ? 'Stop ronde' : 'Uit wachtrij') +
            '</button></div></div>'
          );
        })
        .join('');
      if (list.innerHTML !== cards) list.innerHTML = cards;
      list.onclick = (e) => {
        const { permit, halt } = e.target.dataset;
        if (halt) return learningRequest('stop', undefined, halt);
        const r = d.rounds.find((x) => x.id === permit);
        if (r?.codex?.day) return learningRequest('allowCodex', r.codex.day, permit);
      };
      Q('[data-am="researchStop"]').hidden = !d.running || d.external;
      Q('[data-am="researchUndo"]').hidden = !d.undo || d.running;
      target.innerHTML =
        '<h3>' +
        esc(d.phase) +
        (d.running ? d.end === null ? ' · tot je stopt' : ' · maximaal ' + Math.floor(left / 60) + 'm ' + (left % 60) + 's' : '') +
        '</h3>' +
        (d.topics?.length ? '<p><b>Onderwerpen</b> · ' + esc(d.topics.join(' · ')) + '</p>' : '') +
        (d.topics?.length && d.discovered
          ? '<p>' +
            fmt(d.discovered) +
            ' passende bronnen · ' +
            fmt(d.recent || 0) +
            ' recent bekeken</p>'
          : '') +
        (d.running
          ? '<p>' + (d.resumed ? 'Hervat · ' : '') + (d.end === null ? 'Doorlopend' : 'Tot ' + until) + ' · Verversen kan gewoon.</p>'
          : '') +
        '<p><b id="learnBrainTotal"></b> · +' +
        fmt(d.added) +
        ' deze ronde</p>' +
        '<p>' +
        d.checked +
        ' gecontroleerd' +
        (d.updated ? ' · ' + d.updated + ' bijgewerkt' : '') +
        ' · ' +
        d.failed +
        ' onbruikbaar</p><p>' +
        d.total +
        ' geleerde bronnen · ' +
        d.rules +
        ' geteste regels · ' +
        (d.reviews || 0) +
        ' beoordelingen</p>';
      researchTotal();
      Q('#learnEvents').innerHTML =
        '<p>' +
        Object.entries(d.counts)
          .map(([field, n]) => esc(field) + ' ' + n)
          .join(' · ') +
        '</p>' +
        (d.active.length
          ? '<h3>Bezig met beoordelen</h3>' +
            d.active.map((name) => '<p>' + esc(name) + '</p>').join('')
          : '') +
        (d.current || []).map((x) => '<div class="amTiny">' + esc(x) + '</div>').join('') +
        (d.examples || [])
          .map(
            (r) =>
              '<div class="amSub"><h3>' +
              esc(r.title) +
              '</h3>' +
              designPreview(r) +
              '<p>' +
              esc(r.text) +
              '</p></div>',
          )
          .join('') +
        d.events.map((x) => '<p>' + esc(x) + '</p>').join('') +
        '<p>De ronde stopt eerder als alle bronnen aan bod kwamen. Herstellen draait de kennis en zoekregels van de laatste ronde terug.</p>';
      if (d.running)
        target.insertAdjacentHTML('beforeend', button('followResearch', 'Volg in brein'));
      const used = Object.entries(d.attempts || {}).filter(([, n]) => n > 0);
      if (used.length) {
        const labels = {
          codex: 'Codex',
          google: 'Gemini',
          pilot: 'Copilot',
          router: 'OpenRouter',
          local: 'Lokaal',
          ollama: 'Ollama',
        };
        const note = document.createElement('p');
        note.textContent =
          'Aanroepen deze ronde · ' +
          used.map(([name, n]) => (labels[name] || name) + ' ' + n).join(' · ');
        target.append(note);
      }
      if (key === 'undo') await refresh(true);
    } catch (e) {
      if (serial !== learnSerial) return;
      if (target)
        target.textContent =
          e instanceof TypeError ? 'Verbinding verbroken. Voortgang opnieuw ophalen…' : e.message;
      learnTimer = setTimeout(() => learningRequest('status'), 3000);
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  }
  function renderCard(keep = false) {
    const scroll = keep ? box.scrollTop : 0;
    role = ['agent', 'level'].includes(view) ? param : '';
    selected = view === 'detail' ? param : '';
    all('#amAgents [data-group]').forEach((b) =>
      b.setAttribute('aria-pressed', groups[b.dataset.group]?.id === role),
    );
    const present = role && groups.some(g => g.id === role);
    scene.filter(present ? role : '', null);
    if (selected || present) scene.focus(selected || role, !keep);
    else if (!keep) {
      scene.focus('');
      scene.home();
    }
    Q('[data-am=back]').hidden = !historyStack.length;
    if (view === 'learning') learningPanel();
    if (view === 'detail') renderDetail();
    if (view === 'settings') renderSettings();
    if (view === 'form') renderForm();
    if (view === 'find') {
      title.textContent = 'Geheugen';
      box.innerHTML = `<input type="search" id="amFind" placeholder="Zoek een woord, agent of project" aria-label="Zoeken" maxlength="160" autocomplete="off">
    <select id="amFilter" aria-label="Soort herinnering"><option value="">Alles</option><option value="recent">Nieuw sinds openen</option>${data.libraryCount ? `<option value="roblox">Roblox · LihFolk (${fmt(data.libraryCount)})</option>` : ''}<option value="notes">Eigen notities</option><option value="pins">Vastgezet</option><option value="used">Eerder gebruikt</option><option value="good">Goedgekeurd</option><option value="hidden">Verborgen</option></select>
    <div class="amRow">${button('add', '+ Notitie')}${button('picture', '+ Foto')}${button('test', 'Test geheugen')}</div>
    <div style="margin-top:8px">${button('scope', esc(scope ? excerpt(projectName(scope), 25) : 'Alle gesprekken') + ' ▾')}</div>
    <div id="amResults" class="amSub"></div>`;
      const f = Q('#amFind'),
        sel = Q('#amFilter');
      f.value = query;
      sel.value = filter;
      f.oninput = sel.onchange = () => {
        query = f.value;
        filter = sel.value;
        pageSize = 40;
        results();
      };
      if (!keep) f.focus();
      results();
    }
    if (view === 'test') {
      title.textContent = 'Test geheugen';
      box.innerHTML = `<p>Welke extra herinneringen zou een korte projectvraag meekrijgen? Deze test zoekt lokaal en verbruikt geen AI-tokens.</p>
    <form id="amTest">${projectSelect()}<label class="amTiny">Vraag<textarea required id="amTestInput" maxlength="1600" placeholder="Welke kleur gebruiken we voor de ondertitels?"></textarea></label>
    <button class="amBtn isLight" type="submit">Test vraag</button></form>
    <div id="amTestOutput" class="amSub" aria-live="polite"></div>`;
      const sel = Q('#amFor'),
        out = Q('#amTestOutput');
      sel.selectedIndex = Math.max(
        0,
        roots().findIndex((j) => j.id === (scope || root())),
      );
      sel.onchange = () => {
        out.textContent = '';
        scene.filter('', null);
      };
      Q('#amTestInput').value = query;
      Q('#amTestInput').focus();
      Q('#amTest').onsubmit = async (e) => {
        e.preventDefault();
        const id = projectFromInput(),
          task = Q('#amTestInput').value.trim();
        query = task;
        if (!id) return notify('Kies een project.');
        if (data.disabled.includes(id)) {
          out.textContent = 'Het geheugen van dit project staat uit.';
          return;
        }
        const res = await fetch(url + '/action', {
          method: 'POST',
          body: JSON.stringify({ op: 'atlas', id, memory: { action: 'preview' }, task }),
        });
        const value = await res.json();
        if (projectFromInput() !== id || !out.isConnected) return;
        if (!res.ok) {
          out.textContent = value;
          return;
        }
        const found = value.map((v) => ({ ...keys.get(v.key), text: v.text })).filter((r) => r.key);
        out.innerHTML =
          '<div class="amTiny">Extra context · ' +
          found.length +
          ' van maximaal 2</div>' +
          list(found, 2, 'Geen extra context nodig of geen match. De recente chat gaat al mee.');
        scene.filter('', new Set(found.map((r) => r.key)));
      };
    }
    if (view === 'sources') {
      title.textContent = 'Meegegeven context';
      box.innerHTML =
        '<p>Deze tekstfragmenten zijn geselecteerd voor dit antwoord.</p>' +
        list(
          data.links
            .find((l) => l.turn === param)
            ?.from.map((k) => keys.get(k))
            .filter(Boolean) || [],
        );
    }
    if (view === 'agents' || view === 'levels') {
      const levels = view === 'levels';
      title.textContent = levels ? 'Levels' : 'Agents';
      box.innerHTML =
        (levels
          ? '<p>XP voor alle gesprekken en leerrondes. Open een agent voor de verdeling.</p><p>Nieuwe kennis +2 · opdracht +10 · herstel +15 · test +5 · hergebruik +5 · goedkeuring +20. Levels beginnen bij 20, 80, 180 en 320 XP en lopen onbeperkt door.</p>'
          : '<p>Bekijk per agent de afgeronde stappen en de kernpunten in het geheugen.</p>') +
        groupList(levels);
    }
    if (view === 'agent' || view === 'level') {
      title.textContent = param;
      const work = groups.find((g) => g.id === param)?.work || [];
      const c = palette(param),
        d = levelData(param),
        items = rows.filter((r) => r.agent === param).reverse();
      const stats = [
        ['Resultaten', d.sources.length],
        ['Goedgekeurd', d.good.length],
        ['Moet beter', d.fix.length],
        ['Punten hergebruikt', items.filter((r) => r.used).length],
      ];
      const levels = view === 'level';
      box.innerHTML = `<div class="amMeta" style="--c:${c[0]}"><i class="amDot"></i>${c[1]}${param !== 'Jij' ? `<span class="amBadge">Level ${d.level}</span>` : ''}</div>
    ${
      param !== 'Jij'
        ? `<div class="amReview">${stats.map(([label, n]) => `<div><b>${fmt(n)}</b>${label}</div>`).join('')}</div>
     <div style="--c:${c[0]}">${breakdown(d)}</div>
     <div class="amRow">${button(levels ? 'results' : 'proof', levels ? 'Alle bijdragen' : 'Bekijk bewijs')}${button('levels', 'Alle levels')}</div>`
        : ''
    }
    ${
      liveNames.includes(param)
        ? `<h3>Nu bezig</h3>${researchRoles.includes(param) ? esc(researchInfo) : ''}${jobs
            .filter((j) => !scope || scope === rootOf(j))
            .flatMap((j) =>
              (j.council?.workers || j.team)
                .filter((a) => a.name === param && a.state === 'Bezig')
                .map(
                  (a) =>
                    `<p>${esc(projectName(rootOf(j)))} · ${esc(a.model)}<br>${esc(a.activity || a.message || a.role || '')}</p>`,
                ),
            )
            .join('')}`
        : ''
    }
    ${
      levels
        ? `<h3>Goedgekeurd werk in deze weergave</h3>${list(d.good, pageSize, 'Open een resultaat en kies Goedgekeurd om bewijs toe te voegen.')}${d.fix.length ? `<h3>Moet beter</h3>${list(d.fix)}` : ''}`
        : `${
            work.length
              ? `<h3>Afgeronde stappen · ${fmt(work.length)}</h3>${work
                  .slice(0, pageSize)
                  .map(
                    (w) =>
                      `<p>${esc(projectName(w.project))} · ${esc(w.model || 'Lokaal')}<br><small>${esc(when(w.at))}</small></p>`,
                  )
                  .join('')}`
              : ''
          }${items.length ? `<h3>${fmt(items.length)} herinneringen</h3>${list(items)}` : '<p>Geen eigen kernpunten. Tussenadviezen blijven buiten het geheugen.</p>'}`
    }
    ${(levels ? Math.max(d.good.length, d.fix.length) : Math.max(items.length, work.length)) > pageSize ? button('more', 'Meer laden') : ''}`;
    }
    if (view === 'scope') {
      title.textContent = 'Projecten in beeld';
      box.innerHTML = `<p>Bekijk alles samen of focus op één project. De chat gebruikt alleen het geheugen van haar eigen project.</p>
    <div class="amList"><button data-scope="all">Alle gesprekken ${!scope ? '✓' : ''}</button>${roots()
      .map(
        (j, i) =>
          `<button data-scope="${i}">${esc(projectName(j.id))} ${scope === j.id ? '✓' : ''}<div class="amTiny">${data.rows.filter((r) => !r.hidden && r.root === j.id).length} herinneringen</div></button>`,
      )
      .join('')}</div>${button('projects', 'Projectbeheer')}`;
    }
    if (view === 'photo') {
      title.textContent = 'Jouw foto';
      box.innerHTML = `<canvas id="amThumbnail" width="300" height="160" class="amPhoto"></canvas>
    <p>Gebruik de foto als vorm of bewaar een verkleinde versie met een eigen beschrijving.</p><div class="amRow">${button('shape', 'Toon als punten', 'isLight')}${button('keepPhoto', 'Onthouden')}</div>`;
      showThumb(Q('#amThumbnail'));
    }
    box.scrollTop = scroll;
  }
  function getThumb(key) {
    return key
      ? fetch(url + '/atlas/image/' + key)
          .then((res) => res.blob())
          .then((blob) => createImageBitmap(blob))
      : fetchLocal();
  }
  function fetchLocal() {
    const raw = Uint8Array.from(atob(temporaryPhoto), (s) => s.charCodeAt(0));
    return createImageBitmap(new Blob([raw], { type: 'image/jpeg' }));
  }
  async function showThumb(canvas, key) {
    try {
      const bm = await getThumb(key),
        s = Math.min(canvas.width / bm.width, canvas.height / bm.height);
      canvas
        .getContext('2d')
        .drawImage(
          bm,
          (canvas.width - bm.width * s) / 2,
          (canvas.height - bm.height * s) / 2,
          bm.width * s,
          bm.height * s,
        );
      bm.close();
    } catch {
      notify('Kon de foto niet openen.');
    }
  }
  async function asPoints(key) {
    const bm = await getThumb(key),
      c = document.createElement('canvas'),
      s = Math.min(245 / bm.width, 205 / bm.height);
    c.width = Math.max(1, bm.width * s);
    c.height = Math.max(1, bm.height * s);
    const g = c.getContext('2d');
    g.drawImage(bm, 0, 0, c.width, c.height);
    bm.close();
    const pixels = g.getImageData(0, 0, c.width, c.height).data;
    const luminance = (i) => (pixels[i] * 0.3 + pixels[i + 1] * 0.6 + pixels[i + 2] * 0.1) / 255;
    const points = [],
      dark = luminance(0) + luminance(pixels.length - 4) > 1.4;
    for (let i = 0; i < pixels.length; i += 4) {
      const b = luminance(i),
        r = dark ? 1 - b : b,
        diff = Math.abs(b - luminance(Math.max(0, i - 4)));
      if (Math.random() > 0.015 + r * r * 0.96 + diff * 0.9) continue;
      points.push(
        (i / 4 - c.width * Math.floor(i / 4 / c.width) - c.width / 2) / 101,
        (Math.floor(i / 4 / c.width) - c.height / 2) / 101,
        r * 0.19,
      );
    }
    if (!points.length) throw Error('Kies een foto met meer contrast.');
    form('picture', points);
  }
  Q('#amPicture').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 24 * 1024 * 1024 || !/^image\/(jpeg|png|webp)$/.test(file.type))
        throw Error();
      const bm = await createImageBitmap(file),
        size = Math.min(1, 580 / Math.max(bm.width, bm.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, bm.width * size);
      c.height = Math.max(1, bm.height * size);
      c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
      bm.close();
      const jpeg = c.toDataURL('image/jpeg', 0.76).split(',')[1];
      temporaryPhoto = jpeg;
      open('photo');
    } catch {
      notify('Kies een leesbare JPG, PNG of WebP tot 24 MB.');
    }
  };

  function goChat(r, ask) {
    const latest = threadJobs(r.root)[0];
    if (!latest) return notify('Dit project bestaat niet meer.');
    close();
    choose(latest.id);
    $('#toChat').click();
    if (ask) {
      const el = $('#message');
      const text =
        'Mijn vraag over deze passage uit ' + projectName(r.root) + '\n\n“' + r.text + '”\n\n';
      el.value = (el.value ? el.value + '\n\n' : '') + text;
      el.dispatchEvent(new Event('input'));
      el.focus();
      $('#chatIntent').value = 'ask';
      $('#chatIntent').dispatchEvent(new Event('change'));
      return;
    }
    const node = [...document.querySelectorAll('#dialog .turn')].find(
      (t) => t.dataset.turn === r.turn && t.classList.contains('mine') === (r.slot === -1),
    );
    if (node) {
      if (node.querySelector('details')) node.querySelector('details').open = true;
      node.classList.add('memoryMark');
      if (r.slot >= 0 && r.slot < jobs.find((j) => j.id === r.turn).team.length - 1) {
        const detail = document.createElement('details'),
          label = document.createElement('summary'),
          text = document.createElement('p');
        label.textContent = 'Bijdrage van ' + r.agent;
        text.textContent = jobs.find((j) => j.id === r.turn).team[r.slot].result;
        detail.append(label, text);
        detail.open = true;
        node.querySelector('.amContribution')?.remove();
        detail.className = 'amContribution';
        node.append(detail);
      }
      requestAnimationFrame(() => node.scrollIntoView({ block: 'start' }));
      setTimeout(() => node.classList.remove('memoryMark'), 4000);
    }
  }
  async function act(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset,
      op = d.am,
      r = keys.get(param);
    if (d.point) {
      open('detail', d.point);
      return;
    }
    if (d.xp !== undefined) return open('level', decodeURIComponent(d.xp));
    if (d.group !== undefined) {
      open(d.detail || 'agent', groups[d.group].id);
      return;
    }
    if (d.scope !== undefined) {
      scope = d.scope === 'all' ? '' : roots()[d.scope]?.id || '';
      close();
      update();
      return;
    }
    if (d.form && d.form !== 'picture') {
      form(d.form);
      return;
    }
    if (d.form === 'picture' || op === 'picture') {
      Q('#amPicture').click();
      return;
    }
    if (!op) return;
    if (op === 'newChat') {
      close();
      return newStandalone();
    }
    if (op === 'projects') return drawer(!document.body.classList.contains('drawer'));
    if (op === 'dock') {
      $('#panelSwitch').click();
      return;
    }
    if (op === 'brain' || op === 'center') {
      if (growing) stopGrowth();
      close();
      if (op === 'brain' && mode !== 'brain') form('brain');
      return;
    }
    if (op === 'connect') return window.openNetwork('links');
    if (op === 'network') return $('#showNet').click();
    if (op === 'talk') return $('#openTalk').click();
    if (op === 'meter') return $('#qbadge').click();
    if (op === 'new') {
      close();
      choose('');
      return;
    }
    if (op === 'learning') {
      open('learning');
      return;
    }
    if (op === 'researchExtra') {
      const { day, round } = Q('#learnBudget').dataset;
      if (!day) return;
      if (round) return learningRequest('allowCodex', day, round);
      if (
        !Q('#learnTopics').reportValidity() ||
        !Q('#learnMinutes').reportValidity() ||
        (!Q('#learnContinuous').checked && !Q('#learnMinutes').value)
      )
        return;
      return learningRequest('start', day);
    }
    if (op === 'researchStart') {
      if (
        !Q('#learnTopics').reportValidity() ||
        !Q('#learnMinutes').reportValidity() ||
        (!Q('#learnContinuous').checked && !Q('#learnMinutes').value)
      )
        return;
      return learningRequest(lastResearch?.running ? 'enqueue' : 'start');
    }
    if (op === 'followResearch') {
      scope = '';
      close();
      update();
      return;
    }
    if (op === 'researchStop') return learningRequest('stop');
    if (op === 'researchUndo') return learningRequest('undo');
    if (op === 'grow') return growth(!growing);
    if (op === 'playback') {
      const paused = b.textContent === 'Pauze';
      scene.playback(paused);
      b.textContent = paused ? 'Hervat' : 'Pauze';
      return;
    }
    if (op === 'plus' || op === 'minus') return scene.magnify(op === 'plus' ? 1.38 : 0.725);
    if (op === 'close') return close();
    if (op === 'back') return back();
    if (op === 'recent') {
      Q('#amArrival').hidden = true;
      query = '';
      filter = 'recent';
      open('find');
      return;
    }
    if (op === 'reload') return refresh(true);
    if (op === 'more') {
      pageSize += 40;
      if (view === 'find') results();
      else renderCard(true);
      return;
    }
    if (op === 'test') {
      open('test');
      return;
    }
    if (op === 'moreResults') {
      query = quick.value;
      filter = '';
      open('find');
      return;
    }
    if (op === 'proof' || op === 'results') {
      open(op === 'proof' ? 'level' : 'agent', param);
      return;
    }
    if (['levels', 'settings', 'agents', 'scope', 'find'].includes(op)) {
      open(op);
      return;
    }
    if (op === 'shape') return asPoints(r?.key);
    if (op === 'keepPhoto' || op === 'add' || op === 'edit') {
      if (!jobs.length) {
        close();
        await newStandalone();
        if (!jobs.length) return;
      }
      if (op !== 'keepPhoto') temporaryPhoto = '';
      open('form', op === 'edit' ? param : '');
      return;
    }
    if (!r) return;
    if (op === 'ask' || op === 'source') return goChat(r, op === 'ask');
    if(op==='share')return mutate('shared',r,{value:!r.shared});
    if (op === 'pin') return mutate('pinned', r, { value: !r.pinned });
    if (op === 'hide') {
      await mutate('hidden', r, { value: !r.hidden });
      if (!r.hidden) {
        close();
        notify('Verborgen. Terugzetten kan via Geheugen → Verborgen.');
      }
      return;
    }
    if (op === 'good' || op === 'fix')
      return mutate('review', r, { value: r.review === op ? '' : op });
    if (
      op === 'delete' &&
      (await decision(
        'trash',
        'Notitie verwijderen?',
        'De eigen notitie en een eventuele foto worden definitief verwijderd. Je gesprekken blijven staan.',
        'Verwijderen',
      ))
    ) {
      await mutate('delete', r);
      close();
      notify('Notitie verwijderd.');
    }
  }
  for (const el of [rail, shell])
    el.addEventListener('click', (e) => act(e).catch((err) => notify(err.message)));
  box.addEventListener('input', (e) => {
    if (e.target.id !== 'amSize') return;
    settings.pointSize = clampSize(e.target.valueAsNumber / 100);
    Q('#amWeight').value = e.target.value + '%';
    scene.configure(settings);
    try {
      localStorage.setItem(confKey, JSON.stringify(settings));
    } catch {}
  });
  box.addEventListener('change', async (e) => {
    const pref = e.target.dataset.pref;
    if (pref === 'enabled') {
      try {
        await mutate('enable', { root: projectFromInput() }, { value: e.target.checked });
      } catch (err) {
        e.target.checked = !e.target.checked;
        notify(err.message);
      }
    } else if (pref && Object.hasOwn(settings, pref)) {
      settings[pref] = e.target.checked;
      scene.configure(settings);
      localStorage.setItem(confKey, JSON.stringify(settings));
      saveDisplay(pref, settings[pref]);
    }
  });
  // A direct command stores the note locally, even when no AI has quota.
  $('#composer').addEventListener(
    'submit',
    async (e) => {
      const task = $('#message').value.trim(),
        id = root();
      if (!id || !/^\/onthoud(?:\s|$)/i.test(task)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (sendingRoots.has(id)) return;
      if (staged(id).length) {
        seen.set(id, 'Verwijder eerst je bijlage of voeg de foto toe via Geheugen.');
        chatRender();
        return;
      }
      sendingRoots.add(id);
      try {
        const text = task.slice(8).trim();
        const key = await mutate('add', { root: id }, { type: 'Feit' }, text);
        if (sessionStorage.getItem(draftKey(id))?.trim() === task)
          sessionStorage.removeItem(draftKey(id));
        if (root() === id) {
          if ($('#message').value.trim() === task) {
            $('#message').value = '';
            $('#message').style.height = 'auto';
          }
          seen.set(id, 'Opgeslagen in het projectgeheugen.');
          if (scope && scope !== id) {
            scope = id;
            update();
          }
          open('detail', key);
        }
      } catch (err) {
        seen.set(id, err.message);
      } finally {
        sendingRoots.delete(id);
        chatRender();
      }
    },
    true,
  );
  play.querySelector('input').oninput = (e) => {
    scene.playback(true, Number(e.target.value) / 1000);
    Q('#amPause').textContent = 'Hervat';
  };
  quick.oninput = quickResults;
  Q('#amAsk').onsubmit = (e) => {
    e.preventDefault();
    query = quick.value;
    filter = '';
    open('find');
  };
  window.addEventListener('universe:chat-send', ({ detail }) => {
    if (!detail.pending) {
      if (liveBar.dataset.state === 'sending') liveBar.hidden = true;
      return;
    }
    if ((scope && scope !== detail.root) || currentSignal().active.length) return;
    clearTimeout(fadeLive);
    fadeLive = null;
    liveBar.dataset.state = 'sending';
    liveBar.dataset.motion = String(settings.motion);
    liveBar.querySelector('b').textContent = 'Bericht versturen…';
    liveBar.querySelector('small').hidden = true;
    liveBar.querySelector('.liveModels').hidden = true;
    liveBar.hidden = false;
  });
  window.addEventListener('universe:state', () => refresh());
  window.addEventListener('universe:project', () => {
    decorate();
    if (scope && root() && scope !== root()) {
      scope = root();
      close();
      update();
    }
  });
  document.addEventListener(
    'keydown',
    (e) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        if (growing) stopGrowth();
        if (view || !matches.hidden) {
          close();
          e.stopImmediatePropagation();
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        open('find');
      }
    },
    true,
  );
  const reopenLearning =
    location.hash === '#verbeteren' || sessionStorage.getItem(learningTab) === 'true';
  document.body.classList.add('atlasMode');
  scene.pause(false);
  updateDock();
  status();
  window.dispatchEvent(new Event('resize'));
  markNav();
  if (previous) refresh();
  if (reopenLearning) open('learning');
  else learningRequest('status');
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) learningRequest('status');
  });
})();
