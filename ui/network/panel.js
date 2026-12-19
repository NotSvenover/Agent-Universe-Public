const openWorkshop = (() => {
  const dash = $('#dash'),
    work = $('#work'),
    sky = document.createElement('div');
  $('section').insertAdjacentHTML(
    'beforeend',
    '<div id="halo" aria-hidden="true"><svg viewBox="0 0 400 400" fill="none" stroke="#76d9fa"><circle cx="200" cy="200" r="172" opacity=".16" stroke-width=".45"/><circle class="dial" cx="200" cy="200" r="177" pathLength="240" stroke-width="2.3" stroke-dasharray=".1 .9" opacity=".4"/><circle cx="200" cy="200" r="184" stroke-width=".8" pathLength="360" stroke-dasharray="14 3 2 3 1 67" transform="rotate(-12 200 200)" opacity=".55"/><path d="M7 200h13m360 0h13M200 7v13m0 360v13" stroke-width=".7"/></svg></div><div id="nowTask"></div>',
  );
  sky.id = 'skyNodes';
  $('section').append(sky);
  $('header').insertAdjacentHTML('beforeend', '<button id="showNet">AI-netwerk</button>');
  for (const b of document.querySelectorAll('.exitNet'))
    b.onclick = () => b.closest('dialog').close();
  let inProgress = false,
    data,
    stars = '',
    wire = '',
    root = '',
    ticket = '',
    version = 0;
  const color = (i) => 'hsl(' + ((183 + i * 41) % 360) + ' 85% 72%)';
  const status = (t) => ($('#patchStatus').textContent = t);
  async function api(op, args) {
    const res = await fetch(url + '/action', {
      method: 'POST',
      body: JSON.stringify({ op, id: root, ...args }),
    });
    const v = await res.json();
    if (!res.ok) throw Error(v);
    return v;
  }
  async function connect(key) {
    $('#gemKey').value = '';
    try {
      $('#gemStatus').textContent = (await api('gemini', { key })) ? 'Gekoppeld' : 'Losgekoppeld';
      window.updateNetwork?.();
    } catch (e) {
      $('#gemStatus').textContent = e.message;
    }
  }
  $('#gemConnect').onclick = () => {
    if ($('#gemKey').value.trim()) connect($('#gemKey').value.trim());
  };
  $('#gemOff').onclick = () => connect('');
  dash.onclose = () => ($('#gemKey').value = '');
  async function connector(key) {
    const note = $('#plugNote');
    try {
      if (key) {
        if (
          key === 'session' &&
          !confirm(
            'Open een externe Codex-sessie voor dit project? De Universe-reserve stopt deze sessie niet automatisch.',
          )
        )
          return;
        note.textContent = 'Starten…';
        const res = await fetch(url + '/action', {
          method: 'POST',
          body: JSON.stringify({ op: 'connectorLaunch', key, id: rootOf(job()) }),
        });
        const v = await res.json();
        if (!res.ok) throw Error(v);
        note.textContent =
          key === 'session'
            ? 'Geopend in een apart venster.'
            : 'Rond je aanmelding af en vernieuw de status.';
        return;
      }
      note.textContent = 'Status ophalen…';
      const rows = await api('connectorList', {});
      $('#plugList').replaceChildren();
      for (const { name, status } of rows) {
        const row = document.createElement('div');
        row.style.cssText =
          'display:flex;align-items:center;justify-content:space-between;padding:6px;border-bottom:1px solid #ffffff14';
        row.textContent =
          {
            vidiq: 'vidIQ',
            tokscript: 'TokScript',
            descript: 'Descript',
            elevenlabs: 'ElevenLabs',
            canva: 'Canva',
            kit: 'Kit',
            buffer: 'Buffer',
            chatfuel: 'Chatfuel',
            universe_browser: 'Eigen browser',
            cua_repl: 'Computerbediening',
          }[name] || name;
        const item = document.createElement(status === 'Aanmelden' ? 'button' : 'small');
        item.textContent = status;
        if (status === 'Aanmelden') item.onclick = () => connector(name);
        row.append(item);
        $('#plugList').append(row);
      }
      note.textContent =
        'Canva via Codex in de gewone chat · /canva zoek mijn ontwerpen over Clipverse. Diensten kunnen kosten rekenen.';
    } catch (e) {
      note.textContent = e.message;
    }
  }
  $('#pluginsBox').ontoggle = () => {
    if ($('#pluginsBox').open) connector();
  };
  $('#plugRefresh').onclick = () => connector();
  const cloudBox = $('#syncClip').closest('details');
  function hideSecret() {
    $('#displayCode').value = '';
    $('#displayCode').hidden = true;
    $('#pairCode').value = '';
    $('#cloudShow').textContent = 'Koppelcode tonen';
  }
  dash.addEventListener('close', hideSecret);
  let checking = false;
  async function cloud(op = 'deviceStatus', key) {
    if (checking) return;
    checking = true;
    const label = $('#cloudState');
    try {
      if (op !== 'deviceStatus') label.textContent = 'Even geduld…';
      const d = await api(op, { key });
      $('#cloudOn').hidden = !d.enabled;
      $('#cloudOff').hidden = d.enabled;
      label.textContent =
        (d.enabled ? 'Actief · ' : '') +
        (d.busy ? 'Bezig…' : d.message) +
        (d.at
          ? ' · ' +
            new Date(d.at).toLocaleTimeString('nl-NL') +
            ' · ' +
            d.files +
            ' bestanden · ' +
            d.chats +
            ' gesprekken'
          : '') +
        (d.conflicts?.length
          ? ' · Conflicten (lokale versie behouden) ' + d.conflicts.join(', ')
          : '');
    } catch (e) {
      label.textContent = e.message;
    } finally {
      checking = false;
    }
  }
  cloudBox.ontoggle = () => {
    hideSecret();
    if (cloudBox.open) cloud();
  };
  setInterval(() => {
    if (dash.open && cloudBox.open) cloud();
  }, 7000);
  $('#cloudNew').onclick = () => cloud('devicePair', 'new');
  $('#cloudPair').onclick = () => {
    const v = $('#pairCode').value.trim();
    hideSecret();
    if (v.length === 43) cloud('devicePair', v);
    else $('#cloudState').textContent = 'Gebruik de code van 43 tekens.';
  };
  $('#cloudRun').onclick = () => cloud('deviceNow');
  $('#cloudShow').onclick = async () => {
    if (!$('#displayCode').hidden) return hideSecret();
    const code = await api('deviceCode', {});
    if (!dash.open || !cloudBox.open) return;
    $('#displayCode').value = code;
    $('#displayCode').hidden = false;
    $('#displayCode').select();
    $('#cloudShow').textContent = 'Verbergen';
    setTimeout(hideSecret, 45000);
  };
  $('#cloudPause').onclick = () => {
    if (
      confirm(
        'Bewaar eerst je koppelcode. Loskoppelen wist de code op dit apparaat. De cloudkopie blijft bestaan.',
      )
    ) {
      hideSecret();
      cloud('devicePause');
    }
  };
  $('#syncClip').onclick = async (e) => {
    const button = e.currentTarget,
      note = $('#syncResult');
    button.disabled = true;
    note.textContent = 'GitHub controleren…';
    try {
      const r = await api('syncClipverse', {});
      await load();
      note.textContent =
        'Clipverse staat in Projecten · main · ' +
        r.hash +
        '. Volg bij de eerste installatie de README in de projectmap.';
    } catch (err) {
      note.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
  $('#saveThread').onclick = () => {
    const selected = rootOf(job());
    if (!selected) {
      $('#syncResult').textContent = 'Open eerst een project.';
      return;
    }
    const body = [...threadJobs(selected)]
      .reverse()
      .map((j) =>
        [j.task, ...j.team.filter((a) => a.result).map((a) => a.name + ' · ' + a.result)].join(
          '\n\n',
        ),
      )
      .join('\n\n────────\n\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }));
    link.download = 'Universe-' + selected + '.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  };
  $('#sessionGo').onclick = () => connector('session');
  function clear() {
    ticket = '';
    $('#patchResult').hidden = true;
  }
  work.oninput = clear;
  $('#discardPatch').onclick = () => {
    clear();
    work.close();
  };
  $('#watchNet').onclick = () => work.close();
  async function open(task, self = false) {
    if (work.open) return;
    if (inProgress || (ticket && root === rootOf(job()) && !task)) {
      work.showModal();
      return;
    }
    root = self ? '@universe' : job() ? rootOf(job()) : '';
    clear();
    work.showModal();
    $('#deferPatch').hidden = self;
    $('#watchNet').hidden = self;
    const v = ++version;
    $('#workTitle').textContent = self
      ? 'Agent Universe · lokale wijziging zonder Codex'
      : (currentQuota?.hold ? 'Codex gepauzeerd · ' : '') +
        ($('#projectHeading').textContent || 'Kies een project');
    $('#changeTask').value = self
      ? task
      : task || (job()?.state === 'Gepauzeerd' ? job().task : '');
    $('#startLine').value = 1;
    $('#requestPatch').disabled = true;
    $('#pickSource').replaceChildren();
    $('#pickCoder').replaceChildren();
    status('Bestanden zoeken…');
    try {
      const d = await api('sources', {});
      if (v !== version) return;
      if (!self) $('#pickSource').add(new Option('＋ Nieuw bestand', '+'));
      $('#newSource').hidden = self || !!d.names.length;
      $('#newSource').value = '';
      for (const n of d.names) $('#pickSource').add(new Option(n, n));
      for (const m of d.models) $('#pickCoder').add(new Option(m, m));
      if (d.names.length) $('#pickSource').selectedIndex = self ? 0 : 1;
      if (!d.models.length)
        throw Error('Geen geschikte bronbestanden of programmeermodellen gevonden.');
      $('#requestPatch').disabled = false;
      if (self) {
        const sourceForTask = /netwerk|dashboard|sterren|agenten/i.test(task)
          ? 'ui/network/studio.js'
          : /router|modelkeuze/i.test(task)
            ? 'src/ai/routing.cjs'
            : /server|backend/i.test(task)
              ? 'src/core/server.cjs'
              : /kleurschema|lettertype|chatstijl/i.test(task)
                ? 'ui/app/app.css'
                : /animatie|draaien|puntjes|bolletjes/i.test(task)
                  ? 'ui/brain/scene.js'
                  : /brein|hersenen|geheugen/i.test(task)
                    ? 'ui/brain/memory.js'
                    : 'ui/app/app.js';
        const filename =
          d.names.find((n) => task.includes(n)) ||
          d.names.find((n) => n === sourceForTask) ||
          d.names[0];
        $('#pickSource').value = filename;
        const anchor = /brein|hersenen|animatie/i.test(task)
          ? 'function brainScene'
          : /inklappen|uitklappen/i.test(task)
            ? 'function panel(open)'
            : /bericht(en)? tonen/i.test(task)
              ? 'function chatRender'
              : '#sidePanel #dialog>*';
        $('#startLine').value = filename === 'ui/app/app.js' ? d.anchors?.[anchor] || 1 : 1;
        status(
          'Lokaal voorstel voor Universe. Alleen na jouw bevestiging wordt het bestand gewijzigd.',
        );
        if (task.trim() && task.length <= 1600) $('#requestPatch').click();
        return;
      }
      status(
        'Gebruik Wacht op Codex voor de wachtrij. Een al gepauzeerde opdracht behoudt haar hervatinstelling.',
      );
    } catch (e) {
      status(e.message);
    }
  }

  $('#pickSource').onchange = () => {
    $('#newSource').hidden = $('#pickSource').value !== '+';
    $('#startLine').value = 1;
  };
  $('#deferPatch').onclick = async () => {
    if (ticket || inProgress)
      return status('Er is al een lokaal voorstel. Pas de opdracht aan of sluit het venster.');
    if (root !== rootOf(job())) return status('Open eerst het oorspronkelijke project.');
    if (!root || job()?.state === 'Gepauzeerd' || !$('#changeTask').value.trim())
      return work.close();
    if (!confirm('Opdracht in de wachtrij zetten? Codex begint automatisch zodra er ruimte is.'))
      return;
    try {
      await api('enqueue', { items: [$('#changeTask').value], build: true });
      work.close();
      panel(true);
    } catch (e) {
      status(e.message);
    }
  };
  function sourceKey() {
    return $('#pickSource').value === '+'
      ? '+' + $('#newSource').value.trim()
      : $('#pickSource').value;
  }
  $('#requestPatch').onclick = async () => {
    clear();
    const v = ++version;
    const task = $('#changeTask').value,
      key = sourceKey(),
      model = $('#pickCoder').value,
      items = $('#startLine').value;
    if (task.length > 1600) return status('Maak je opdracht korter dan 1601 tekens.');
    inProgress = true;
    $('#requestPatch').disabled = true;
    $('#deferPatch').disabled = true;
    status(model + ' schrijft code voor ' + key + '…');
    try {
      const r = await api('propose', { task, key, model, items });
      if (v !== version) return;
      if (
        [task, key, model, items].some(
          (x, i) =>
            x !==
            [$('#changeTask').value, sourceKey(), $('#pickCoder').value, $('#startLine').value][i],
        )
      )
        return status('Invoer gewijzigd. Maak opnieuw een voorstel.');
      ticket = r.key;
      $('#oldText').textContent = r.find;
      $('#newText').textContent = r.replace;
      $('#reviewText').textContent = (r.reviewer || 'Controle') + ' · ' + r.review;
      status(
        (r.model || model) + ' · Controleer de wijziging in ' + key + '. Nog niets opgeslagen.',
      );
      $('#patchResult').hidden = false;
      $('#patchStatus').scrollIntoView();
    } catch (e) {
      if (v === version) status(e.message);
    } finally {
      if (v === version) {
        inProgress = false;
        $('#requestPatch').disabled = false;
        $('#deferPatch').disabled = false;
      }
    }
  };
  $('#applyPatch').onclick = async () => {
    const key = ticket;
    clear();
    try {
      status((await api('apply', { key })).message);
    } catch (e) {
      status(e.message);
    }
  };
  function show(name = '') {
    if (window.openNetwork) return window.openNetwork(name ? 'activity' : 'overview', name);
    if (!dash.open) dash.showModal();
    $('#netClose').onclick = () => dash.close();
    $('#netTime').textContent = 'Start Universe opnieuw';
  }
  $('#showNet').onclick = () => show();
  function drawNet() {
    if (!data?.monthly) return;
    const { monthly, catalog, active, recent } = data;
    const current = active.find((e) => e.job === job()?.id) || active[0];
    $('#nowTask').textContent = current
      ? [
          active.length > 1 ? active.length + ' actief' : '',
          current.model,
          current.role,
          current.task?.slice(0, 68),
        ]
          .filter(Boolean)
          .join('   ·   ')
      : '';
    if (!$('#gemStatus').textContent)
      $('#gemStatus').textContent = data.gemini ? 'Gekoppeld' : 'Niet gekoppeld';
    if (document.body.classList.contains('atlasMode')) {
      if (dash.open) window.drawNetwork?.(data);
      return;
    }
    const rows = [...monthly];
    for (const name of catalog)
      if (!rows.some((r) => r.name === name))
        rows.push({
          name,
          calls: 0,
          status: name.startsWith('gpt-') ? 'Gedeeld Codex-quotum' : 'Limiet onbekend',
        });
    const coords = new Map(),
      nodes = rows.filter((r) => r.name !== 'Codex (eerder)');
    nodes.forEach(({ name }, i) => {
      const a = (2 * Math.PI * (i + 0.33)) / nodes.length,
        r = 0.86 + 0.11 * Math.cos(i * 3);
      coords.set(name, [50 + 46 * r * Math.cos(a), 50 + 46 * r * Math.sin(a)]);
    });
    const hash = JSON.stringify([...coords.keys()]);
    if (hash !== stars) {
      stars = hash;
      sky.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"></svg>';
      wire = '';
      nodes.forEach(({ name }, i) => {
        const b = document.createElement('button'),
          [x, y] = coords.get(name);
        b.style.cssText = 'left:' + x + '%;top:' + y + '%;--t:' + color(i);
        b.dataset.model = name;
        b.dataset.edge = x < 20 ? 'l' : x > 80 ? 'r' : '';
        b.onclick = () => show(name);
        sky.append(b);
      });
    }
    const events = [...active, ...recent];
    sky.querySelectorAll('button').forEach((b, i) => {
      const r = nodes[i],
        ev = active.find((e) => e.model === r.name);
      b.classList.toggle('lit', !!ev);
      b.setAttribute('aria-label', r.name + ' · ' + (ev?.role || (ev ? 'Actief' : r.status)));
    });

    const senders = (e) => (e.sources?.length ? e.sources : e.from ? [e.from] : []);
    coords.set('Universe', [50, 50]);
    const live = events.filter((e) => coords.has(e.model) && (!e.end || Date.now() - e.end < 8500));
    const links = live.flatMap((e) => {
      const src = senders(e).filter((n) => coords.has(n) && n !== e.model);
      const paths = (src.length ? src : ['Universe']).map((n) => [n, e.model, '#65eaff']);
      if (e.end) paths.unshift([e.model, 'Universe', e.error ? '#ff808c' : '#ffce87']);
      return paths;
    });
    const pairs = [...new Map(links.map((p) => [p.join('|'), p])).values()];
    if (wire !== JSON.stringify(pairs)) {
      wire = JSON.stringify(pairs);
      if (!sky.querySelector('output')) sky.append(document.createElement('output'));
      sky.querySelectorAll('button').forEach((b) =>
        b.classList.toggle(
          'linked',
          pairs.some(([a, c]) => [a, c].includes(b.dataset.model)),
        ),
      );
      sky.firstChild.innerHTML = pairs
        .map(([a, b, c]) => {
          const [x, y] = coords.get(a),
            [u, v] = coords.get(b);
          const path =
            'M' +
            x +
            ' ' +
            y +
            ' Q' +
            ((x + u) / 2 + (v - y) * 0.17) +
            ' ' +
            ((y + v) / 2 - (u - x) * 0.17) +
            ' ' +
            u +
            ' ' +
            v;
          return (
            '<path d="' +
            path +
            '" stroke="' +
            c +
            '" opacity=".65" fill="none" stroke-width=".18"/>' +
            (matchMedia('(prefers-reduced-motion: reduce)').matches
              ? ''
              : '<path d="' +
                path +
                '" pathLength="100" fill="none" stroke="' +
                c +
                '" stroke-width=".34" stroke-linecap="round" stroke-dasharray="14 86"><animate attributeName="stroke-dashoffset" from="14" to="-86" dur="1.8s" repeatCount="indefinite"/></path>')
          );
        })
        .join('');
    }
    sky.querySelector('output').innerHTML = live
      .slice(0, 3)
      .map(
        (e) =>
          '<div style="color:' +
          (e.error ? '#ff808c' : e.end ? '#ffce87' : '#87edff') +
          '">' +
          esc(
            (e.end
              ? e.model + ' → Universe'
              : (senders(e).join(' + ') || 'Universe') + ' → ' + e.model) +
              ' · ' +
              (e.role || 'Gesprek') +
              (e.error ? ' · fout' : ''),
          ) +
          '</div>',
      )
      .join('');
    if (dash.open) window.drawNetwork?.(data);
  }
  async function refreshNet() {
    try {
      if (!document.hidden) {
        data = await (await fetch(url + '/totals')).json();
        drawNet();
        if (
          work.open &&
          data.active?.some((e) => e.job === root && e.from && e.role === 'Codecontrole')
        )
          status(
            'Codecontrole door ' +
              data.active.find((e) => e.job === root && e.role === 'Codecontrole').model +
              '…',
          );
      }
    } catch {
      if (dash.open) $('#netTime').textContent = 'Geen verbinding';
    } finally {
      setTimeout(refreshNet, data?.active?.length ? 900 : 1600);
    }
  }
  refreshNet();
  return open;
})();
