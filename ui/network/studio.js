(() => {
  const el = (id) => document.getElementById(id);
  const dash = el('dash'),
    ctx = el('netContext'),
    close = el('netClose'),
    tabs = el('netTabs');
  const html = (s) =>
    String(s ?? '').replace(
      /[<>"'&]/g,
      (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[k],
    );
  const fmt = (n) =>
    Number.isFinite(n) ? n.toLocaleString('nl-NL', { maximumFractionDigits: 2 }) : '—';
  const date = (n, time = true) =>
    n && !isNaN(new Date(n))
      ? new Date(n).toLocaleString('nl-NL', {
          day: 'numeric',
          month: 'short',
          ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
        })
      : '';
  const clock = (n) =>
    new Date(n).toLocaleTimeString('nl-NL', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  const duration = (ms) => {
    const s = Math.floor(Math.max(0, ms) / 1000);
    return s < 1 ? '< 1 s' : s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + (s % 60) + ' s';
  };
  const choices = { all: 'Iedereen', auto: 'Slim', one: 'Eén AI', offline: 'Lokaal' };
  const modes = {
    all: 'Ieder geselecteerd model dat beschikbaar is helpt mee, ook bij een kleine vraag. Ze delen hun uitkomsten met één uitvoerder. Deze keuze gebruikt meer tijd en tegoed.',
    auto: 'Bij korte vragen geven maximaal twee snelle modellen advies en maakt een derde het antwoord. Bij grotere opdrachten werkt het hele team mee.',
    one: 'Eén model krijgt de opdracht. Je kunt zelf kiezen welk model dat is.',
    offline:
      'Alleen de geselecteerde modellen op deze pc ontvangen de opdracht. Er is geen cloudtegoed nodig.',
  };
  const tones = {
    claude: '#ffaa89',
    router: '#9adafa',
    codex: '#81efd1',
    gemini: '#8fb9ff',
    pilot: '#c0a3ff',
    local: '#ffc783',
    ollama: '#f3b77b',
    other: '#99a6b9',
  };
  const glyph = {
    claude: '<path d="M12 2v20M2 12h20M5 5l14 14M5 19 19 5M8 3l8 18M3 16l18-8"/>',
    router: '<path d="M3 12h4c6 0 6-7 12-7m0 14c-6 0-6-7-12-7m9-10 4 3-4 3m0 8 4 3-4 3"/>',
    codex: '<rect x="3" y="4" width="18" height="16" rx="4"/><path d="m7 9 3 3-3 3m6 0h4"/>',
    gemini:
      '<path d="M12 2c.9 6.4 3.6 9.1 10 10-6.4.9-9.1 3.6-10 10-.9-6.4-3.6-9.1-10-10 6.4-.9 9.1-3.6 10-10Z"/>',
    pilot:
      '<path d="M4 13v4l4 3h8l4-3v-4M2 12v4m20-4v4M5 8l2-4 5-1 5 1 2 4M12 9v1M7 15v1M17 15v1"/><rect x="4" y="7" width="7" height="5" rx="2"/><rect x="13" y="7" width="7" height="5" rx="2"/>',
    local:
      '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6" rx=".7"/><path d="M9 2v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3M9 19v3m6-3v3"/>',
    arrow: '<path d="m9 6 6 6-6 6"/>',
    back: '<path d="m15 6-6 6 6 6"/>',
    layers: '<path d="m3 7 9-4 9 4-9 4z M3 12l9 4 9-4M3 17l9 4 9-4"/>',
  };
  const icon = (name) =>
    '<svg viewBox="0 0 24 24" aria-hidden="true">' + (glyph[name] || glyph.local) + '</svg>';
  const logo = (id) =>
    '<span class="netLogo" style="--nc:' + tones[id] + '">' + icon(id) + '</span>';
  const paint = (id, markup) => {
    const box = el(id);
    if (box._stamp === markup) return;
    const keep = box.querySelector('details[open]')?.id,
      was = document.activeElement,
      focusId = box.contains(was) ? was?.id : '';
    box.innerHTML = markup;
    box._stamp = markup;
    if (keep && el(keep)) el(keep).open = true;
    if (focusId && el(focusId)) el(focusId).focus({ preventScroll: true });
  };
  let panel = 'overview',
    filter = '',
    service = '',
    target = '',
    currentRoot = '',
    snapshot = null,
    totals = null,
    limits = null;
  let loading = false,
    writing = false,
    updated = 0,
    stale = false;
  const latestQuota = () =>
    currentQuota?.at >= (snapshot?.quota?.at || 0)
      ? currentQuota
      : snapshot?.quota || currentQuota || {};
  const modelName = (m) =>
    m?.startsWith('OpenRouter · ')
      ? m.slice(13).replace(/:free$/, '')
      : m === 'GitHub Copilot'
        ? 'Copilot · Auto'
        : m === 'Gemini'
          ? 'Gemini 3.1 Flash-Lite'
          : String(m || '');
  const families = () => {
    const models = snapshot?.families || [];
    const all = models.map((x) => ({ ...x, models: [...x.models] }));
    const extra = all.find((f) => f.id === 'ollama'),
      local = all.find((f) => f.id === 'local');
    if (extra && local) {
      local.models.push(...extra.models);
      local.enabled = local.models.length > 0;
      local.status = 'Geïnstalleerd';
    }
    const cx = all.find((f) => f.id === 'codex'),
      q = latestQuota();
    if (cx && cx.models.length) {
      cx.enabled = !!q.windows?.length && !q.hold;
      cx.status = !q.windows?.length
        ? 'Meting ontbreekt'
        : q.dayOnly
          ? 'Dagbudget beschermd'
          : q.hold
            ? 'Reserve actief'
            : 'Gekoppeld';
    }
    return all
      .filter((x) => x.id !== 'ollama')
      .sort(
        (a, b) =>
          ['codex', 'gemini', 'claude', 'pilot', 'router', 'local'].indexOf(a.id) -
          ['codex', 'gemini', 'claude', 'pilot', 'router', 'local'].indexOf(b.id),
      );
  };
  function groupName(m) {
    if (/^Claude(?: · |$)/.test(m)) return 'claude';
    if (/^OpenRouter · /.test(m)) return 'router';
    if (/^gpt-|^Codex/.test(m)) return 'codex';
    if (/^Gemini/.test(m) || m?.endsWith('· Google')) return 'gemini';
    if (/Copilot/.test(m)) return 'pilot';
    if (/^(Ollama · |Qwen |Gemma |DeepSeek |Mistral )/.test(m)) return 'local';
    return 'other';
  }
  const live = () => totals?.active || [];
  const configs = () => routeSettings.crew || {};
  const pref = (id) =>
    configs()[id] ||
    configs().default || { mode: 'all', access: 'always', excluded: [], interview: 'auto' };
  const label = (id) => (id === 'default' ? 'Alle projecten' : projectName(id) || 'Dit project');
  const modeFor = (id) =>
    pref(id).model || routeSettings.routes?.[id] || routeSettings.routing || 'Hybride';
  const setting = () => pref(currentRoot);
  const warn = (text) => {
    el('netAlert').textContent = text || '';
    el('netAlert').hidden = !text;
  };
  const localOnly = () => setting().mode === 'offline';
  function activeIn(f) {
    return live().filter((a) => groupName(a.model) === f.id);
  }
  function available(f) {
    const one = setting().mode === 'one' ? modeFor(currentRoot) : 'Hybride';
    return !f.enabled || (localOnly() && f.id !== 'local')
      ? []
      : f.models.filter(
          (m) =>
            !f.paused?.includes(m) &&
            !setting().excluded.includes(m) &&
            (one === 'Hybride' || (one === 'Codex' ? f.id === 'codex' : one === m)),
        );
  }
  async function post(data) {
    const res = await fetch(url + '/action', { method: 'POST', body: JSON.stringify(data) });
    const value = await res.json();
    if (!res.ok) throw Error(value);
    return value;
  }
  async function get(name) {
    const res = await fetch(url + '/' + name);
    if (!res.ok) throw Error('Meting mislukt');
    return res.json();
  }
  function paintMap(groups) {
    const qty = groups.reduce((n, f) => n + available(f).length, 0);
    const pt = (a, r) =>
      [306 + Math.cos((a * Math.PI) / 180) * r, 161 + Math.sin((a * Math.PI) / 180) * r]
        .map((n) => n.toFixed(2))
        .join(' ');
    const line = (a, r, s) => 'M' + pt(a, r) + ' L' + pt(a, s);
    const arc = (a, b, r) => 'M' + pt(a, r) + ' A' + r + ' ' + r + ' 0 0 1 ' + pt(b, r);
    let svg =
      '<svg class="netOrb" viewBox="0 0 612 322" role="group" aria-label="Verbindingen met de beschikbare modellen"><defs>' +
      '<radialGradient id="haloNet"><stop stop-color="#75f3d9" stop-opacity=".16"/><stop offset="1" stop-color="#63c7b9" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="coreNet" cx=".5" cy=".2" r=".83"><stop stop-color="#203d3a"/><stop offset="1" stop-color="#101b1c"/></radialGradient></defs>' +
      '<circle cx="306" cy="161" r="151" fill="url(#haloNet)"/><g stroke="#648f91" fill="none">' +
      [81, 102, 128, 144]
        .map(
          (r, i) =>
            '<circle cx="306" cy="161" r="' +
            r +
            '" stroke-width=".75" stroke-dasharray="' +
            (i % 2 ? '1 4' : 'none') +
            '" opacity="' +
            (i % 2 ? 0.58 : 0.19) +
            '"/>',
        )
        .join('') +
      '<path d="M306 8v28m0 247v30M144 161h29m266 0h29" opacity=".28"/>' +
      '<path d="' +
      Array.from({ length: 120 }, (_, i) => line(3 * i, 68, i % 5 ? 71 : 75)).join('') +
      '" opacity=".65"/></g>';
    const frame = {
      codex: [190, 257, 22, 44, 219],
      gemini: [282, 348, 454, 44, 321],
      pilot: [102, 168, 22, 210, 141],
      local: [12, 78, 454, 210, 39],
    };
    if (groups.some((f) => f.id === 'claude'))
      Object.assign(frame, {
        gemini: [273, 332, 454, 32, 309],
        claude: [339, 381, 454, 127, 360],
        local: [30, 85, 454, 222, 52],
      });
    if (groups.some((f) => f.id === 'router'))
      Object.assign(frame, {
        codex: [208, 267, 22, 32, 231],
        router: [159, 201, 22, 127, 180],
        pilot: [95, 150, 22, 222, 128],
      });
    for (const f of groups) {
      const [a, b, x, y, base] = frame[f.id],
        col = tones[f.id],
        members = available(f),
        n = f.models.length;
      const active = activeIn(f),
        on = f.enabled && members.length > 0,
        sub = active.length
          ? active.length + ' actief'
          : !f.enabled
            ? f.id === 'local'
              ? 'Niet geladen'
              : f.status === 'Reserve actief'
                ? 'Reserve actief'
                : 'Niet inzetbaar'
            : !members.length
              ? 'Uitgeschakeld'
              : members.length + (members.length === 1 ? ' model' : ' modellen');
      const anchor = x < 306 ? x + 130 : x + 6,
        end = pt(base, 134).split(' ');
      const trace =
        'M' + anchor + ' ' + (y + 34) + ' H' + (x < 306 ? 179 : 433) + ' L' + end.join(' ');
      svg +=
        '<g class="netFamily ' +
        (service === f.id ? 'hot' : '') +
        '" id="netOrb-' +
        f.id +
        '" data-family="' +
        f.id +
        '" role="button" aria-label="' +
        html(f.title + ' · ' + sub) +
        '" tabindex="0" style="color:' +
        col +
        '">' +
        '<path d="' +
        arc(a - 2, b + 2, 128) +
        '" fill="none" stroke="currentColor" opacity="' +
        (on ? 0.48 : 0.1) +
        '" stroke-width="1"/>' +
        '<path d="' +
        trace +
        '" stroke="currentColor" fill="none" opacity="' +
        (on ? 0.58 : 0.22) +
        '"/>' +
        '<rect x="' +
        x +
        '" y="' +
        y +
        '" class="netTag" width="136" height="68" rx="10" fill="#121619" fill-opacity=".92" stroke="currentColor" stroke-opacity="' +
        (on ? 0.32 : 0.12) +
        '"/>' +
        '<g transform="translate(' +
        (x + 13) +
        ' ' +
        (y + 14) +
        ') scale(.83)" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        glyph[f.id] +
        '</g>' +
        '<text class="nGName" x="' +
        (x + 40) +
        '" y="' +
        (y + 30) +
        '" font-size="16" font-family="Segoe UI, sans-serif" font-weight="600" fill="#edf1f4">' +
        html(f.title) +
        '</text>' +
        '<text class="nGSub" x="' +
        (x + 14) +
        '" y="' +
        (y + 52) +
        '" font-family="Segoe UI,sans-serif" font-size="13" fill="' +
        (active.length ? col : '#b3bcc6') +
        '">' +
        html(sub) +
        '</text>';
      for (const [idx, m] of f.models.entries()) {
        const angle = n === 1 ? (a + b) / 2 : a + (b - a) * ((idx + 0.3) / (n - 0.4)),
          [cx, cy] = pt(angle, 128).split(' ');
        const run = active.find((e) => e.model === m),
          handoff = live().some((e) => e.sources?.includes(m)),
          used = !!run || handoff;
        const path = 'M' + pt(angle, 126) + ' Q' + pt(angle + 6, 91) + ' ' + pt(angle + 4, 65);
        const enabled = members.includes(m);
        svg +=
          '<g><title>' +
          html(
            modelName(m) +
              ' · ' +
              (run
                ? run.role
                : handoff
                  ? 'Bijdrage ontvangen'
                  : enabled
                    ? 'Beschikbaar'
                    : 'Niet geselecteerd'),
          ) +
          '</title>' +
          '<path class="netPath" d="' +
          path +
          '" stroke="currentColor" stroke-width="1" fill="none" opacity="' +
          (used ? 0.66 : enabled ? 0.26 : 0.07) +
          '"/>' +
          (used
            ? '<path class="netFlow ' +
              (handoff || run?.sources?.length ? '' : 'reverse') +
              '" d="' +
              path +
              '" stroke="currentColor" stroke-width="2" fill="none" pathLength="150"/>'
            : '') +
          '<circle cx="' +
          cx +
          '" cy="' +
          cy +
          '" r="' +
          (used ? 11 : 7.5) +
          '" class="' +
          (used ? 'netDotLive' : '') +
          '" fill="currentColor" opacity="' +
          (used ? 0.38 : enabled ? 0.14 : 0.05) +
          '"/>' +
          '<circle class="nGPip" cx="' +
          cx +
          '" cy="' +
          cy +
          '" r="' +
          (used ? 5 : 3.7) +
          '" fill="' +
          (enabled || used ? 'currentColor' : '#111417') +
          '" stroke="currentColor" stroke-opacity=".62"/></g>';
      }
      svg += '</g>';
    }
    svg +=
      '<circle cx="306" cy="161" r="61" fill="url(#coreNet)" stroke="#76e1cc" stroke-opacity=".45"/>' +
      '<circle cx="306" cy="161" r="57" fill="none" stroke="#76e1cc" stroke-opacity=".12"/>' +
      '<g text-anchor="middle" font-family="Segoe UI,sans-serif"><text x="306" y="168" fill="#effffb" font-size="41" font-weight="600">' +
      qty +
      '</text><text x="306" y="189" fill="#9ad7ca" font-size="13">inzetbaar</text></g></svg>';
    paint('netMap', svg);
  }
  function gauge(left, tag) {
    const percent = Math.max(0, Math.min(100, left));
    return (
      '<span class="netPool" aria-hidden="true" style="--nc:' +
      tones[tag] +
      '"><i style="width:' +
      percent +
      '%"></i></span>'
    );
  }
  function metric(label, value) {
    return (
      '<div class="netRow"><span>' +
      html(label) +
      '</span><span class="netMuted">' +
      html(value) +
      '</span></div>'
    );
  }
  function info(f) {
    const p = snapshot.copilot,
      q = latestQuota(),
      g = totals?.geminiUsage || [];
    if (!f.enabled && !(f.id === 'codex' && q.windows?.length) && !(f.id === 'pilot' && p))
      return [f.status, f.id === 'local' ? 'Lokale installatie controleren' : f.detail];
    switch (f.id) {
      case 'codex':
        return [
          q.daily
            ? fmt(q.daily.used) + ' / ' + q.daily.limit.toLocaleString('nl-NL') + '% dagbudget'
            : fmt(q.remaining) + '% over',
          q.dayOnly
            ? 'Dagbudget beschermd · per opdracht beslissen'
            : q.hold
              ? 'Reserve actief · andere diensten kunnen verder'
              : q.windows
                  .map(
                    (w) =>
                      (w.minutes === 10080
                        ? 'Week'
                        : w.minutes === 300
                          ? '5 uur'
                          : w.minutes + ' min') +
                      ' ' +
                      fmt(w.left) +
                      '%',
                  )
                  .join('  ·  ') +
                '  ·  Reserve ' +
                q.reserve +
                '%',
          q.daily
            ? Math.min(100, (q.daily.limit ? q.daily.used / q.daily.limit : 1) * 100)
            : q.remaining,
        ];
      case 'pilot':
        return p?.unlimited
          ? ['Onbeperkt', 'Chat is beschikbaar']
          : [
              Number.isFinite(p?.left) ? fmt(p.left) + '% over' : 'Gekoppeld',
              Number.isFinite(p?.max)
                ? fmt(p.used) + ' van ' + fmt(p.max) + ' chatverzoeken gebruikt'
                : 'Geen limiet ontvangen',
              p?.left,
            ];
      case 'claude':
        return [
          f.models.length === 1 ? '1 model' : f.models.length + ' modellen',
          'Fable vraagt per opdracht toestemming',
        ];
      case 'router':
        return [
          f.models.length + ' gratis',
          fmt(snapshot.free?.usage?.day) + ' / 50 aanvragen in 24 uur',
        ];
      case 'gemini':
        return [
          f.models.length - (f.paused?.length || 0) + ' beschikbaar',
          g.length
            ? fmt(g.reduce((t, x) => t + x.rpd, 0)) + ' aanvragen vandaag · limieten per model'
            : 'Daglimiet per model',
        ];
      default:
        return [f.models.length + ' lokaal', 'Geen cloudtegoed nodig'];
    }
  }

  function viewProvider(f) {
    const [big, sub, pct] = info(f);
    return (
      '<button class="netQuotaBtn" data-family="' +
      f.id +
      '" id="netService-' +
      f.id +
      '" style="--nc:' +
      (f.enabled ? tones[f.id] : '#d6aa83') +
      '">' +
      logo(f.id) +
      '<span><span class="netRow"><strong>' +
      html(f.title) +
      '</strong><b>' +
      html(big) +
      '</b></span>' +
      '<small>' +
      html(sub) +
      '</small>' +
      (Number.isFinite(pct) ? gauge(pct, f.id) : '') +
      '</span>' +
      icon('arrow') +
      '</button>'
    );
  }
  function quotaDetails(f) {
    const q = latestQuota(),
      p = snapshot.copilot;
    let body = '';
    if (f.id === 'codex') {
      const b = q.daily;
      if (b)
        body +=
          '<div>' +
          metric('Dagbudget', fmt(b.used) + ' / ' + b.limit.toLocaleString('nl-NL') + '%') +
          gauge(Math.min(100, (b.limit ? b.used / b.limit : 1) * 100), f.id) +
          '</div><small>' +
          html(dayBreakdown(b)) +
          '</small><small>Accountbreed' +
          (b.partial ? ' sinds ' + html(date(b.since)) : '') +
          ' · Om middernacht en bij de weekreset verdeelt Universe het resterende tegoed over de resterende kalenderdagen. Het laatste procentpunt blijft beschermd. De accountmeter kan achterlopen.</small>';
      for (const w of q.windows || []) {
        const title =
          w.minutes === 300 ? '5 uur' : w.minutes === 10080 ? 'Week' : w.minutes + ' min';
        body +=
          '<div>' +
          metric(title + ' · ' + fmt(w.left) + '% over', 'Reset ' + date(w.reset)) +
          gauge(w.left, f.id) +
          '</div>';
      }
      if (!q.windows?.length) body += metric('Beschikbaarheid', 'Nog geen geldige accountmeting');
      const reserve = q.reserve || 5;
      body +=
        '<label class="netRow">Codex-reserve<select aria-label="Codex-reserve" id="netReserve">' +
        [5, 10, 15, 20, 25, 30, 40]
          .map(
            (n) =>
              '<option value="' +
              n +
              '" ' +
              (n === reserve ? 'selected' : '') +
              '>' +
              n +
              '%</option>',
          )
          .join('') +
        '</select></label>' +
        '<small>Alle Codex-modellen delen dit tegoed. Nieuwe stappen stoppen bij ' +
        (reserve + 5) +
        '% resterend. Bij ' +
        reserve +
        '% onderbreekt Universe ook lopende Codex-stappen. Andere beschikbare diensten kunnen verder.</small>';
    } else if (f.id === 'pilot') {
      if (p) {
        body +=
          metric(
            'Beschikbaar',
            p.unlimited ? 'Onbeperkt' : Number.isFinite(p.left) ? fmt(p.left) + '%' : 'Onbekend',
          ) +
          (Number.isFinite(p.max) && !p.unlimited
            ? metric('Gebruikte chatverzoeken', fmt(p.used) + ' / ' + fmt(p.max))
            : '') +
          (p.reset ? metric('Reset', date(p.reset)) : '') +
          '<small>Auto laat GitHub kiezen. Universe toont extra varianten alleen als Copilot ze voor dit account zonder meerkosten aanbiedt.</small>';
      } else
        body +=
          '<small>De aanmelding kon niet worden gecontroleerd. Vernieuw eerst de verbindingen.</small>';
      body +=
        '<a href="https://github.com/settings/billing" target="_blank" rel="noreferrer">Verbruik bij GitHub ↗</a>';
    } else if (f.id === 'claude') {
      body +=
        '<small>Open AI instellen voor je Claude-modellen of een eenmalige Fable-opdracht. Het beschikbare tegoed hangt van je account af.</small>';
    } else if (f.id === 'router') {
      const u = snapshot.free.usage;
      body +=
        metric('In de laatste 24 uur', fmt(u.day) + ' / ' + fmt(u.dayLimit)) +
        metric('In de laatste minuut', fmt(u.minute) + ' / ' + fmt(u.minuteLimit)) +
        '<small>Universe telt alleen lokale aanvragen. De aanbieder kan andere of strengere grenzen hanteren. Grok doet alleen mee als er een gratis variant is.</small>';
    } else if (f.id === 'gemini') {
      const gu = (totals?.geminiUsage || []).filter((x) => f.models.includes(x.model));
      if (gu.length)
        body += gu
          .map(
            (x) =>
              '<div><strong>' +
              html(modelName(x.model)) +
              '</strong>' +
              (x.reason
                ? '<small>' +
                  html(x.reason) +
                  (x.until > Date.now() ? ' · opnieuw vanaf ' + clock(x.until) : '') +
                  '</small>'
                : x.success
                  ? '<small>Antwoord ontvangen om ' + clock(x.success) + '</small>'
                  : '') +
              metric('Verzoeken per minuut', fmt(x.rpm) + ' / ' + fmt(x.maxRpm)) +
              metric('Invoertokens per minuut', fmt(x.tpm) + ' / ' + fmt(x.maxTpm)) +
              metric('Verzoeken vandaag', fmt(x.rpd) + ' / ' + fmt(x.maxRpd)) +
              '</div>',
          )
          .join('');
      body +=
        '<small>Universe telt zijn eigen aanvragen op deze pc. De maxima volgen het ingestelde AI Studio-profiel. De daglimiet vernieuwt om middernacht in Californië. Andere apps en wijzigingen bij Google kunnen verschil geven.</small>' +
        '<a href="https://aistudio.google.com/rate-limit?timeRange=last-28-days' +
        (limits?.project ? '&amp;project=' + encodeURIComponent(limits.project) : '') +
        '" target="_blank" rel="noreferrer">Alle metingen in Google AI Studio ↗</a>';
    } else {
      body +=
        metric('Geïnstalleerd', f.models.length + ' modellen') +
        metric('Actieve taken', activeIn(f).length) +
        '<small>De computer verdeelt de rekenkracht en het geheugen. Grotere modellen werken zo nodig om de beurt. Schakel in Team over naar Lokaal om alleen deze modellen te gebruiken.</small>';
    }
    return (
      '<button class="netTextBtn netBack" data-family="" id="netBack">' +
      icon('back') +
      'Alle diensten</button><div class="netRow"><h3>' +
      html(f.title) +
      '</h3><span class="netMono">' +
      html(f.status) +
      '</span></div>' +
      '<div class="netMeta">' +
      body +
      '</div><div class="netModelTags">' +
      f.models.map((m) => '<span>' + html(modelName(m)) + '</span>').join('') +
      '</div>' +
      '<div class="netRow"><button class="netTextBtn" data-goto="team">Team beheren ' +
      icon('arrow') +
      '</button><button class="netTextBtn" data-goto="links">Koppelingen ' +
      icon('arrow') +
      '</button></div>'
    );
  }
  function renderTotal() {
    if (!totals?.monthly) return;
    const rows = totals.monthly.filter((r) => r.name !== 'Codex (eerder)'),
      d = limits?.desktop;
    const callCount = rows.reduce((n, r) => n + (r.calls || 0), 0),
      counted = rows.reduce((n, r) => n + (r.measured || 0), 0);
    const items = [
      ['codex', 'Codex'],
      ['gemini', 'Google'],
      ['pilot', 'Copilot'],
      ['claude', 'Claude'],
      ['router', 'OpenRouter'],
      ['local', 'Lokaal'],
      ['other', 'Overig'],
    ]
      .map(([key, title]) => {
        const part = rows.filter((r) => groupName(r.name) === key);
        return {
          key,
          title,
          tokens: part.reduce((n, r) => n + (r.tokens || 0), 0),
          used: part.some((r) => r.calls),
          measured: part.some((r) => r.measured),
        };
      })
      .filter((x) => x.used || x.measured || x.key !== 'other');
    const sum = items.reduce((n, i) => n + i.tokens, 0);
    const saved = d?.count
      ? 'De losse Codex-meting bevat ' +
        fmt(d.total) +
        ' tokens in ' +
        fmt(d.count) +
        ' sessies die deze maand zijn gestart, inclusief ' +
        fmt(d.cached) +
        ' uit cache. Hier kan overlap met Universe in zitten. Die telling staat apart.'
      : 'Er is geen losse meting van Codex-desktopsessies beschikbaar.';
    const time = new Date().toLocaleString('nl-NL', { month: 'long', year: 'numeric' });
    const result =
      '<div class="netRow"><div><div class="netOver">Gemeten in Universe · ' +
      html(time) +
      '</div><div class="netSum">' +
      (counted ? fmt(sum) : callCount ? '—' : '0') +
      ' <span>tokens</span></div></div>' +
      '<span class="netMono">' +
      fmt(callCount) +
      ' aanroepen · ' +
      fmt(counted) +
      ' tokenmetingen</span></div>' +
      '<div class="netBar" aria-hidden="true">' +
      items
        .filter((i) => i.tokens)
        .map((i) => '<i style="--nc:' + tones[i.key] + ';flex:' + i.tokens + ';min-width:3px"></i>')
        .join('') +
      '</div>' +
      '<div class="netLegend">' +
      items
        .map(
          (i) =>
            '<div><i style="--nc:' +
            tones[i.key] +
            '"></i><small>' +
            i.title +
            '</small><b>' +
            (i.measured || !i.used ? fmt(i.tokens) : '—') +
            '</b></div>',
        )
        .join('') +
      '</div>' +
      '<details id="netCalculation"><summary>Hoe is dit berekend?</summary><p>Dit is de som van gerapporteerde tokens op deze computer. Een streepje betekent dat er wel aanvragen waren, maar geen tokenaantallen zijn doorgegeven. Eerdere onvolledige Codex-metingen zijn weggelaten. De balk toont het aandeel per dienst. De diensten hebben elk hun eigen limieten.</p><p>' +
      html(saved) +
      '</p></details>';
    paint('netTotal', result);
  }
  function renderOverview() {
    const groups = families(),
      focus = groups.find((f) => f.id === service);
    el('netMode').innerHTML = icon('layers') + 'Team · ' + choices[setting().mode];
    el('netPulse').textContent = live().length ? fmt(live().length) + ' actief' : 'In rust';
    el('netPulse').dataset.busy = live().length > 0;
    if (!snapshot && stale) {
      paint('netMap', '<div class="netEmpty">Geen meting beschikbaar</div>');
      paint(
        'netQuotas',
        '<h3>Diensten</h3><div class="netEmpty">Controleer je verbinding en probeer het opnieuw.</div>',
      );
    } else if (!snapshot) {
      paint('netMap', '<div class="netEmpty">Verbindingen controleren…</div>');
      paint(
        'netQuotas',
        '<h3>Diensten</h3><div class="netEmpty">We controleren de aanmeldingen en limieten.</div>',
      );
    } else {
      paintMap(groups);
      const top =
        '<div class="netRow"><h3>Diensten</h3><button data-goto="team" class="netTextBtn">Team beheren ' +
        icon('arrow') +
        '</button></div>';
      if (
        !el('netQuotas').contains(document.activeElement) ||
        document.activeElement?.tagName !== 'SELECT'
      )
        paint(
          'netQuotas',
          focus
            ? quotaDetails(focus)
            : top + '<div class="netProviders">' + groups.map(viewProvider).join('') + '</div>',
        );
    }
    renderTotal();
  }
  function actions(key, values, selected) {
    return (
      '<div class="netTabsChoice">' +
      Object.entries(values)
        .map(
          ([v, name]) =>
            '<button data-attr="' +
            key +
            '" data-set="' +
            v +
            '" id="netOpt-' +
            key +
            '-' +
            v +
            '" aria-pressed="' +
            (v === selected) +
            '">' +
            name +
            '</button>',
        )
        .join('') +
      '</div>'
    );
  }
  function renderTeam() {
    const p = pref(target),
      groups = families(),
      hasOverride = target !== 'default' && Object.hasOwn(configs(), target);
    const manual = modeFor(target),
      list = groups.flatMap((f) => f.models);
    const labelRoot = label(currentRoot);
    const picks = groups
      .map((f) => {
        const disabled = !f.enabled || (p.mode === 'offline' && f.id !== 'local');
        return (
          '<div class="netGroup ' +
          (disabled ? 'off' : '') +
          '" style="--nc:' +
          tones[f.id] +
          '"><div class="netGroupTitle">' +
          icon(f.id) +
          html(f.title) +
          '<small>' +
          html(p.mode === 'offline' && f.id !== 'local' ? 'Lokaal gekozen' : f.status) +
          '</small></div>' +
          '<div class="netChecks">' +
          f.models
            .map(
              (m) =>
                '<label class="netToggle"><input id="netExclude' +
                list.indexOf(m) +
                '" type="checkbox" data-use="' +
                html(m) +
                '" ' +
                (p.excluded.includes(m) ? '' : 'checked') +
                ' ' +
                (disabled ? 'disabled' : '') +
                '>' +
                html(modelName(m)) +
                '</label>',
            )
            .join('') +
          '</div></div>'
        );
      })
      .join('');
    let modeOption = '';
    if (p.mode === 'one') {
      const options = ['Hybride', ...list.filter((m) => !p.excluded.includes(m))];
      if (!options.includes(manual)) options.push(manual);
      modeOption =
        '<div class="netSetting"><label for="netSingle">Model</label><select id="netSingle">' +
        options
          .map(
            (m) =>
              '<option value="' +
              html(m) +
              '" ' +
              (m === manual ? 'selected' : '') +
              '>' +
              html(m === 'Hybride' ? 'Automatisch kiezen' : modelName(m)) +
              '</option>',
          )
          .join('') +
        '</select><p>Een vast gekozen model krijgt als enige je opdracht. Bij uitval kun je een ander model kiezen.</p></div>';
    }
    const header =
      '<div class="netIntro"><div><h3>Je team</h3><p>Wijzigingen gelden vanaf de volgende opdracht.</p></div><select id="netScope" aria-label="Instellingen toepassen op">' +
      (currentRoot !== 'default'
        ? '<option value="project" ' +
          (target !== 'default' ? 'selected' : '') +
          '>' +
          html(labelRoot) +
          '</option>'
        : '') +
      '<option value="default" ' +
      (target === 'default' ? 'selected' : '') +
      '>Standaard voor alle projecten</option></select></div>';
    const help =
      target === 'default'
        ? 'De standaard geldt ook voor nieuwe projecten. Bestaande projectkeuzes blijven behouden.'
        : hasOverride
          ? 'Dit project heeft eigen instellingen.'
          : 'Dit project volgt de standaard.';
    const note =
      '<p class="netNote">' +
      help +
      '</p>' +
      (hasOverride
        ? '<button class="netTextBtn" data-attr="inherit" data-set="true">Volg weer de standaard</button>'
        : '');
    paint(
      'netTeam',
      header +
        '<div class="netTools"><div class="netBlock"><div class="netSetting"><h3>Samenwerking</h3>' +
        actions('mode', choices, p.mode) +
        '<p>' +
        modes[p.mode] +
        '</p></div>' +
        modeOption +
        '<div class="netSetting"><h3>Toegang tot bestanden</h3>' +
        actions(
          'access',
          { always: 'Altijd aanpassen', ask: 'Eerst vragen', read: 'Alleen lezen' },
          p.access,
        ) +
        '<p>' +
        {
          always:
            'Universe mag bij een bewerkopdracht bestanden lezen, aanmaken en wijzigen in de projectmap en gekoppelde werkmappen op deze pc.',
          ask: 'Universe vraagt je eerst om toestemming voor wijzigingen aan projectbestanden.',
          read: 'Universe mag projectbestanden lezen en advies geven. Schrijven staat uit.',
        }[p.access] +
        '</p></div>' +
        '<div class="netSetting"><h3>Eco</h3>' +
        actions('eco', { auto: 'Automatisch', on: 'Aan', off: 'Uit' }, p.eco || 'auto') +
        '<p>Automatisch bespaart bij korte vragen in Slim. Aan begrenst ook bij grotere taken de extra adviezen. Expliciete teamverzoeken en controles blijven gelden.</p></div>' +
        '<div class="netSetting"><h3>Interview vóór uitvoering</h3>' +
        actions('interview', { auto: 'Bij onduidelijkheid', always: 'Altijd' }, p.interview) +
        '<p>Je krijgt maximaal drie vragen tegelijk. Met Interview in je chat kun je het ook voor één bericht aanzetten.</p>' +
        note +
        '</div></div>' +
        '<div class="netBlock"><div class="netRow"><h3>Modellen</h3><button class="netTextBtn" data-attr="excluded" data-set="all">Alle selecteren</button></div>' +
        '<div class="netGroups">' +
        (picks || '<p class="netMuted">Modellen ophalen…</p>') +
        '</div><p class="netNote">Geselecteerde diensten kunnen je opdracht, relevante chatcontext, bestanden en bijdragen van andere modellen ontvangen. Kies Lokaal om de opdracht op deze pc te houden.</p></div></div>',
    );
  }
  function routerSummary(info) {
    if (!info) return;
    el('routerRemove').hidden = !info.connected;
    const txt =
      info.grok === true
        ? 'Grok gratis beschikbaar.'
        : info.grok === false
          ? 'Grok heeft nu geen gratis variant.'
          : 'Gratis beschikbaarheid nog niet bevestigd.';
    const number = Number.isInteger(info.available)
      ? info.available + ' gratis tekstmodellen gevonden. '
      : '';
    el('routerStatus').textContent = info.status + '. ' + number + txt;
  }
  async function setRouter(action) {
    const box = el('routerDetails'),
      note = el('routerNote');
    const value = action === 'save' ? el('routerKey').value.trim() : '';
    if (action === 'save' && (!value || !el('routerAccept').checked)) {
      note.textContent = 'Vul je sleutel in en bevestig het delen van projectinformatie.';
      return;
    }
    if (action !== 'check') el('routerKey').value = '';
    box.inert = true;
    note.textContent = 'Controleren…';
    try {
      if (action === 'check') {
        const data = await post({ op: 'freeCatalog' });
        if (snapshot) snapshot.free = data;
        routerSummary(data);
      } else {
        await post({ op: 'freeAccess', key: value, approved: action === 'save' });
        el('routerAccept').checked = false;
        await refresh(true);
      }
      note.textContent =
        action === 'remove'
          ? 'Losgekoppeld.'
          : action === 'save'
            ? 'Gratis modellen gekoppeld. Je kunt modellen per project selecteren onder Team.'
            : 'Aanbod gecontroleerd.';
    } catch (e) {
      note.textContent = e.message || 'Koppeling controleren mislukt.';
    } finally {
      box.inert = false;
    }
  }
  el('routerSave').onclick = () => setRouter('save');
  el('routerCheck').onclick = () => setRouter('check');
  el('routerRemove').onclick = () => setRouter('remove');
  let setupInfo,
    setupTimer,
    checkingSetup = false;
  async function providerSetup(key = 'status') {
    if (checkingSetup) return;
    clearTimeout(setupTimer);
    checkingSetup = true;
    const note = el('netSetupNote'),
      busy = setupInfo?.busy;
    if (key !== 'status') {
      note.hidden = false;
      note.textContent = 'Even geduld…';
      note.removeAttribute('data-error');
    }
    try {
      setupInfo = await post({ op: 'providerSetup', key });
      note.textContent = setupInfo.message || '';
      note.hidden = !note.textContent;
      note.toggleAttribute('data-error', setupInfo.ok === false);
      if (busy && !setupInfo.busy && setupInfo.ok) refresh(true);
    } catch (e) {
      note.hidden = false;
      note.toggleAttribute('data-error', true);
      note.textContent = e.message || 'Koppeling controleren mislukt. Vernieuw de meting.';
    } finally {
      checkingSetup = false;
      if (setupInfo?.busy && dash.open && panel === 'links')
        setupTimer = setTimeout(() => providerSetup(), 1200);
      if (dash.open && panel === 'links') renderLinks();
    }
  }
  function renderLinks() {
    routerSummary(snapshot?.free);
    const info = setupInfo,
      groups = families();
    function account(id, name, detail, box) {
      const f = groups.find((g) => g.id === id),
        installed = info?.[id],
        ready = id === 'pilot' ? f?.linked && f.status !== 'Uitgeschakeld' : f?.enabled && f.models.length;
      if (id === 'pilot' && ready)
        detail = f.enabled ? 'Je bent aangemeld bij GitHub Copilot.' : f.detail;
      let status = f?.status || (snapshot ? 'Niet gekoppeld' : 'Controleren…'),
        action;
      if (id === 'claude' || f?.status === 'Uitgeschakeld') {
        action = '<button type="button" data-onboard="' + id + '">AI instellen</button>';
      } else if (box) {
        const text =
          box === 'localDetails'
            ? 'Modellen instellen'
            : f?.models.length
              ? 'Beheren'
              : 'Sleutel invoeren';
        action = '<button type="button" data-linkbox="' + box + '">' + text + '</button>';
        if (id === 'local')
          action += '<button type="button" data-onboard="local">Zes lokale modellen</button>';
      } else {
        const key = installed ? 'login-' + id : id === 'pilot' ? 'install-extras' : 'install-codex';
        if (installed === false) {
          status = 'Installatie nodig';
          detail = info.npm
            ? id === 'pilot'
              ? 'Installeer Copilot en de extra onderdelen voor lokale AI. Meld je daarna aan bij GitHub.'
              : 'Installeer Codex op deze pc. Meld je daarna aan met ChatGPT.'
            : 'Installeer Node.js met npm en open Universe opnieuw.';
        }
        const label =
          info?.busy && info.action === key
            ? 'Bezig…'
            : !info
              ? 'Controleren…'
              : !installed
                ? 'Installeren'
                : ready
                  ? id === 'pilot' ? 'Account wisselen' : 'Opnieuw aanmelden'
                  : 'Aanmelden';
        action =
          '<button type="button" data-setup="' +
          key +
          '"' +
          (!info || info.busy || (!installed && !info.npm) ? ' disabled' : '') +
          '>' +
          label +
          '</button>';
      }
      return (
        '<div class="netBlock netAccount"' +
        (ready ? ' data-ready' : '') +
        '><div class="netIdentity">' +
        logo(id) +
        '<div><b>' +
        name +
        '</b><small>' +
        html(status) +
        '</small></div></div><p>' +
        detail +
        '</p><div class="netOptions">' +
        action +
        (f?.models.length
          ? '<button type="button" data-provider="' + id + '">Details</button>'
          : '') +
        '</div></div>'
      );
    }
    paint(
      'netAccounts',
      [
        account(
          'codex',
          'Codex',
          'Gebruik je ChatGPT-account. Je rondt de aanmelding af in je browser.',
        ),
        account(
          'gemini',
          'Google Gemini',
          'Maak een gratis sleutel in Google AI Studio en plak die één keer hieronder.',
          'gemDetails',
        ),
        account(
          'claude',
          'Claude',
          'Kies de Claude-modellen die mogen meewerken. Voor Fable geef je per opdracht toestemming.',
        ),
        account(
          'pilot',
          'GitHub Copilot',
          'Meld je aan via GitHub. Universe gebruikt alleen de beschikbare gratis modellen.',
        ),
        account(
          'router',
          'OpenRouter',
          'Koppel een sleutel om meerdere gratis modellen te gebruiken.',
          'routerDetails',
        ),
        account(
          'local',
          'Op deze pc',
          'Eco 2.0 · altijd actief. Past gelijktijdige taken en geheugengebruik aan je pc aan.' +
            (snapshot?.lanes?.automatic ? ' ' + Number(snapshot.lanes.resident) + ' ingebouwde modellen geladen · ' +
             Number(snapshot.lanes.hits) + ' keer hergebruikt · maximaal ' + Number(snapshot.lanes.capacity) + ' tegelijk.' +
             (snapshot.lanes.disk >= 90 ? ' Drukke schijf, laden vertraagd.' : '') : ''),
          'localDetails',
        ),
      ].join(''),
    );
  }

  function renderActivity() {
    const joined = jobs.filter((j) => j.council && !j.empty),
      queue = joined.filter((j) => j.state === 'Bezig');
    const last =
      queue.find((j) => rootOf(j) === currentRoot) ||
      queue[0] ||
      joined.find((j) => rootOf(j) === currentRoot) ||
      joined[0];
    const present = live().concat(totals?.recent || []);
    const remembered = joined
      .slice(0, 6)
      .flatMap((j) =>
        j.team
          .filter((a) => a.start && a.state !== 'Bezig')
          .map((a) => ({
            model: a.model,
            role: a.name,
            sources: a.sources,
            start: a.start,
            end: a.end || a.start,
            job: j.id,
            error: a.state === 'Fout',
            outcome: a.state,
          })),
      )
      .sort((a, b) => b.start - a.start);
    const rows = present.concat(
      remembered.filter(
        (r) =>
          !present.some(
            (e) =>
              e.job === r.job &&
              e.model === r.model &&
              e.role === r.role &&
              Math.abs(r.start - e.start) < 3000,
          ),
      ),
    );
    const all = [
      ...new Set([
        ...families().flatMap((f) => f.models),
        ...rows.map((e) => e.model),
        ...(filter ? [filter] : []),
      ]),
    ];
    const filtered = rows
      .filter(
        (r) => !filter || r.model === filter || r.from === filter || r.sources?.includes(filter),
      )
      .slice(0, 50);
    const title =
      '<div class="netIntro"><div><h3>Activiteit</h3><p>Bekijk welke modellen werken en wie hun bijdrage ontvangt.</p></div>' +
      '<select id="netFocus" aria-label="Activiteit per model"><option value="">Alle modellen</option>' +
      all
        .map(
          (m) =>
            '<option value="' +
            html(m) +
            '" ' +
            (m === filter ? 'selected' : '') +
            '>' +
            html(modelName(m)) +
            '</option>',
        )
        .join('') +
      '</select></div>';
    if (!el('netEvents'))
      el('netActivity').innerHTML =
        '<div id="netActivityTop"></div><div id="netHistory"></div><div class="netBlock" id="netEvents"></div>';
    if (document.activeElement !== el('netFocus')) paint('netActivityTop', title);
    const done = last?.team.filter((a) => a.state === 'Klaar').length || 0;
    paint(
      'netHistory',
      last
        ? '<div class="netBlock netJob"><div class="netRow"><b>' +
            html(label(rootOf(last))) +
            ' · ' +
            html(last.state === 'Bezig' ? last.council.phase : last.state) +
            '</b>' +
            '<span class="netMono">' +
            done +
            ' / ' +
            last.team.length +
            ' klaar</span></div><div class="netBar">' +
            last.team
              .map(
                (a) =>
                  '<i style="flex:1;--nc:' +
                  { Klaar: '#8ce8ce', Bezig: '#80bafb', Overgeslagen: '#9f714a', Fout: '#ed957e' }[
                    a.state
                  ] +
                  '"></i>',
              )
              .join('') +
            '</div>' +
            progressClock(last) +
            '<small>' +
            html(
              last.team
                .filter((a) => a.state === 'Bezig')
                .map((a) => a.name + ' · ' + modelName(a.model))
                .join('  ·  ') ||
                (last.state === 'Klaar'
                  ? 'Eindresultaat van ' + modelName(last.team.at(-1)?.model)
                  : last.pauseReason || last.state),
            ) +
            '</small></div>'
        : '',
    );
    paint(
      'netEvents',
      filtered
        .map((e) => {
          const g = groupName(e.model),
            sources = e.sources?.length ? e.sources : e.from ? [e.from] : [];
          const j = jobs.find((j) => j.id === e.job);
          const status = e.outcome || (e.error ? 'Fout' : e.end ? 'Klaar' : 'Bezig');
          const cls = e.error || status === 'Overgeslagen' ? ' bad' : '';
          return (
            '<div class="netEvent"><time title="' +
            html(date(e.start)) +
            '">' +
            clock(e.start) +
            '</time>' +
            logo(g) +
            '<div><strong>' +
            html(modelName(e.model)) +
            '</strong> · ' +
            html(e.role || 'Gesprek') +
            (j ? '<small>' + html(label(rootOf(j))) + '</small>' : '') +
            (sources.length
              ? '<p>' +
                html(sources.map(modelName).join(' + ')) +
                ' → ' +
                html(modelName(e.model)) +
                '</p>'
              : '') +
            '</div>' +
            '<div class="netLive' +
            cls +
            '">' +
            html(status) +
            '<small>' +
            html(duration((e.end || Date.now()) - e.start)) +
            '</small></div></div>'
          );
        })
        .join('') ||
        '<div class="netEmpty"><h3>Geen activiteit</h3><p>' +
          (filter
            ? 'Er zijn nog geen bijdragen van dit model.'
            : 'Zodra je een opdracht geeft, verschijnen de bijdragen hier.') +
          '</p></div>',
    );
  }
  function render() {
    if (!dash.open) return;
    ctx.textContent = label(currentRoot);
    el('workCount').textContent = live().length || '';
    if (panel === 'overview') renderOverview();
    if (panel === 'activity') renderActivity();
    if (
      panel === 'team' &&
      !writing &&
      (document.activeElement?.tagName !== 'SELECT' ||
        !el('netTeam').contains(document.activeElement))
    )
      renderTeam();
    if (panel === 'links') renderLinks();
  }
  function activate(name) {
    panel = name;
    for (const tab of tabs.querySelectorAll('[data-panel]'))
      tab.setAttribute('aria-current', tab.dataset.panel === panel);
    for (const section of dash.querySelectorAll('[data-view]'))
      section.hidden = section.dataset.view !== panel;
    el('netScroll').scrollTop = 0;
    render();
    if (panel === 'links') providerSetup();
  }
  async function refresh(fresh = false) {
    if (loading) return;
    loading = true;
    el('netRefresh').disabled = true;
    warn('');
    el('netTime').textContent = 'Controleren…';
    const extra = get('limits')
      .then((v) => {
        limits = v;
        render();
      })
      .catch(() => {});
    const latest = get('totals')
      .then((v) => {
        totals = v;
        render();
      })
      .catch(() => {});
    try {
      snapshot = await (fresh ? post({ op: 'fleet' }) : get('fleet'));
      if (!snapshot?.families) throw Error('Geen meting');
      updated = Date.now();
      stale = false;
      el('netTime').textContent = snapshot.at ? clock(snapshot.at) : 'Bijgewerkt';
    } catch {
      stale = true;
      el('netTime').textContent = 'Offline';
      warn(
        snapshot
          ? 'Bijwerken mislukt. Je ziet de laatste meting.'
          : 'Geen verbinding met de lokale server. Controleer of Universe draait en vernieuw de meting.',
      );
      if (!snapshot) paint('netMap', '<div class="netEmpty">Geen meting beschikbaar</div>');
    } finally {
      loading = false;
      el('netRefresh').disabled = false;
      render();
    }
    await Promise.all([extra, latest]);
  }
  async function change(value) {
    if (writing) return;
    writing = true;
    warn('');
    el('netTeam').inert = true;
    try {
      if (Object.hasOwn(value, 'reserve')) {
        currentQuota = await post({ op: 'reserve', limit: value.reserve });
        if (snapshot) snapshot.quota = currentQuota;
        quotaUI();
      } else {
        await post({ op: 'strategy', id: target, items: value });
        await load();
        el('netTime').textContent = 'Opgeslagen';
      }
    } catch (e) {
      warn(e.message || 'Instelling opslaan mislukt.');
    } finally {
      writing = false;
      el('netTeam').inert = false;
      el('netTeam')._stamp = '';
      render();
    }
  }
  dash.addEventListener('click', (e) => {
    const b = e.target.closest('button,[data-family]');
    if (!b) return;
    const d = b.dataset;
    if (d.panel || d.goto) {
      service = '';
      activate(d.panel || d.goto);
    } else if (d.onboard) {
      window.dispatchEvent(new CustomEvent('universe:setup', { detail: d.onboard }));
    } else if (d.setup) providerSetup(d.setup);
    else if (d.linkbox) {
      const box = el(d.linkbox);
      box.open = true;
      box.scrollIntoView({ block: 'start' });
      const field = box.querySelector('input[type=password]') || box.querySelector('button');
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: 'nearest' });
    } else if (d.provider) {
      service = d.provider;
      activate('overview');
    } else if (d.family !== undefined) {
      service = d.family;
      render();
      if (service && innerWidth <= 880) el('netQuotas').scrollIntoView({ block: 'nearest' });
      if (b.tagName === 'BUTTON' && service) el('netBack')?.focus({ preventScroll: true });
    } else if (d.attr)
      change({ [d.attr]: d.attr === 'inherit' ? true : d.attr === 'excluded' ? [] : d.set });
  });
  dash.addEventListener('keydown', (e) => {
    if ([' ', 'Enter'].includes(e.key) && e.target.classList.contains('netFamily')) {
      e.preventDefault();
      service = e.target.dataset.family;
      render();
      el('netBack')?.focus();
    }
  });
  dash.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'netScope') {
      target = t.value === 'default' ? 'default' : currentRoot;
      renderTeam();
    }
    if (t.id === 'netSingle') change({ model: t.value });
    if (t.id === 'netFocus') {
      filter = t.value;
      renderActivity();
    }
    if (t.id === 'netReserve') change({ reserve: Number(t.value) });
    if (t.dataset.use) {
      const excluded = new Set(pref(target).excluded);
      if (t.checked) excluded.delete(t.dataset.use);
      else excluded.add(t.dataset.use);
      change({ excluded: [...excluded] });
    }
  });
  window.addEventListener('universe:setup-closed', () => {
    if (dash.open) refresh(true);
  });
  dash.addEventListener('close', () => {
    warn('');
    el('routerKey').value = '';
    el('routerAccept').checked = false;
    el('gemKey').value = '';
    el('cloudShow').closest('details').open = false;
  });
  el('netRefresh').onclick = () => {
    if (panel === 'links') providerSetup();
    refresh(true);
  };
  el('netFindLocal').onclick = async () => {
    if (loading) return;
    el('netFoundLocal').textContent = 'Zoeken…';
    await refresh(true);
    el('netFoundLocal').textContent = stale
      ? 'Zoeken mislukt.'
      : (families().find((f) => f.id === 'local')?.models || []).join(', ') ||
        'Geen modellen gevonden. Staat Ollama aan?';
  };
  close.onclick = () => dash.close();
  el('netAgentMemory').onclick = () => {
    dash.close();
    if (document.body.classList.contains('cxWide')) window.chat2.toggleLayout();
    el('amListAll').click();
  };
  window.openNetwork = (tab = 'overview', model = '') => {
    currentRoot = rootOf(job()) || 'default';
    target = currentRoot;
    service = '';
    filter = model;
    if (!dash.open) dash.showModal();
    activate(tab);
    if (dash.contains(document.activeElement) && document.activeElement?.id === 'netRefresh')
      el('netClose').focus({ preventScroll: true });
    refresh(false);
  };
  window.drawNetwork = (data) => {
    totals = data;
    if (!dash.open) return;
    if (!stale && Date.now() - updated > 180000 && !loading) refresh(false);
    render();
  };
  window.updateNetwork = () => {
    if (dash.open) refresh(true);
  };
  window.addEventListener('universe:state', render);
})();
