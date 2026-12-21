(() => {
  const el = (id) => document.getElementById(id);
  const win = el('uvStart'),
    form = el('uvChoose'),
    links = el('uvLinks');
  if (!win || !form || !el('atlasRail') || location.hash === '#live-verbeteren') return;
  const names = {
    claude: 'Claude',
    codex: 'ChatGPT · Codex',
    gemini: 'Gemini',
    pilot: 'GitHub Copilot',
  };
  const sources = {
    qwen: ['Qwen 3 4B', 'Qwen/Qwen3-4B-GGUF'],
    gemma: ['Gemma 3 4B', 'bartowski/google_gemma-3-4b-it-GGUF'],
    coder: ['Qwen Coder 3B', 'Qwen/Qwen2.5-Coder-3B-Instruct-GGUF'],
    coder7: ['Qwen Coder 7B', 'Qwen/Qwen2.5-Coder-7B-Instruct-GGUF'],
    mistral: ['Mistral 7B', 'bartowski/Mistral-7B-Instruct-v0.3-GGUF'],
    deepseek: ['DeepSeek R1 7B', 'bartowski/DeepSeek-R1-Distill-Qwen-7B-GGUF'],
  };
  let state,
    timer,
    revision = 0;
  function make(parent, tag, text = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }
  function note(text = '', warning = false) {
    el('uvNote').textContent = text;
    el('uvNote').classList.toggle('uvWarn', warning);
  }
  function bind(node, fn) {
    node.type = 'button';
    node.onclick = async () => {
      node.disabled = true;
      note();
      try {
        await fn();
      } catch (e) {
        note(e.message, true);
      } finally {
        node.disabled = false;
      }
    };
    return node;
  }
  const button = (parent, name, fn) => bind(make(parent, 'button', name), fn);
  async function post(data) {
    const res = await fetch(location.pathname + '/action', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok) throw Error(result);
    return result;
  }
  const act = (key, more = {}) => post({ op: 'eersteStart', key, ...more });
  const read = (name) => [...new FormData(form).getAll(name)];
  const showClaude = () => {
    el('uvClaudeOptions').hidden = !read('ai').includes('claude');
  };
  function showForm() {
    revision++;
    form.hidden = false;
    links.hidden = true;
    el('uvExit').hidden = state.first;
    el('uvTitle').textContent = 'Welke AI’s wil je koppelen?';
    for (const input of form.elements) {
      if (input.name === 'ai')
        input.checked =
          (!state.first || state.existing) && state.settings.providers.includes(input.value);
      if (input.name === 'variant') input.checked = state.settings.allowed.includes(input.value);
      if (input.name === 'lokaal') input.checked = !state.first && input.value === 'later';
    }
    if (state.existing)
      note('De eerder beschikbare diensten staan aangevinkt. Je kunt je selectie aanpassen.');
    const rows = el('uvSources');
    rows.replaceChildren();
    for (const item of state.downloads.files) {
      const [name, repo] = sources[item.key];
      const a = make(rows, 'a', name + (item.present ? ' · aanwezig' : ' · ontbreekt'));
      a.target = '_blank';
      a.rel = 'noreferrer';
      a.href = 'https://huggingface.co/' + repo;
    }
    const gb = (state.downloads.missing / 2 ** 30).toLocaleString('nl-NL', {
      maximumFractionDigits: 1,
    });
    el('uvSpace').textContent = state.downloads.missing
      ? 'Nog ongeveer ' + gb + ' GiB nodig voor de modellen. Bewaar ook ruimte voor de software.'
      : 'Alle zes bestanden staan op je pc. Met Nu downloaden controleer je de inhoud.';
    showClaude();
  }
  function update(data) {
    state = data;
    const d = data.downloads,
      s = data.setup,
      p = el('uvProgress');
    const count = d.files.filter((f) => f.present).length;
    el('uvLocalNews').textContent =
      count +
      ' van ' +
      d.files.length +
      ' aanwezig. ' +
      (d.current ? sources[d.current][0] + ' · ' : '') +
      (d.message || '') +
      (!s.extras && !s.busy ? ' De lokale software ontbreekt nog.' : '');
    p.hidden = !d.busy || !d.total;
    p.max = d.total || 1;
    p.value = d.bytes;
    el('uvStop').hidden = !d.busy;
    el('uvDownload').hidden = d.busy;
    el('uvDownload').textContent =
      count === 6 && s.extras ? 'Bestanden controleren' : 'Ontbrekende onderdelen downloaden';
    el('uvSetupNews').textContent = s.message || '';
    clearTimeout(timer);
    if (win.open && (s.busy || d.busy)) {
      timer = setTimeout(async () => {
        try {
          const next = await act('status');
          update(next);
          if (!links.hidden && ((s.busy && !next.setup.busy) || (d.busy && !next.downloads.busy)))
            await cards();
        } catch (e) {
          note(e.message, true);
        }
      }, 1400);
    }
  }
  function fable(box, rows) {
    const options = rows.filter((m) => m.once);
    if (!options.length || !state.settings.allowed.includes('fable')) return;
    const d = make(box, 'details');
    make(d, 'summary', 'Eenmalige Fable-opdracht');
    make(
      d,
      'p',
      'Alleen je tekst hieronder gaat naar Fable. Het antwoord blijft in dit venster totdat je het sluit of vernieuwt.',
    );
    const model = make(d, 'select');
    model.setAttribute('aria-label', 'Fable-versie');
    for (const m of options) model.add(new Option(m.label, m.label));
    const input = make(d, 'textarea');
    input.maxLength = 12000;
    input.placeholder = 'Wat wil je Fable vragen?';
    input.setAttribute('aria-label', 'Opdracht voor Fable');
    const answer = make(d, 'output');
    button(d, 'Opdracht controleren', async () => {
      const proposal = await act('voorstel', { task: input.value, model: model.value });
      const approved = window.confirm(
        proposal.label + ' één keer gebruiken? Dit verbruikt Claude-tegoed.\n\n' + proposal.text,
      );
      answer.textContent = approved ? 'Antwoord ophalen…' : 'Geannuleerd';
      try {
        const result = await act('besluit', { id: proposal.ticket, approved });
        answer.textContent = approved ? result : 'Geannuleerd';
      } catch (e) {
        answer.textContent = e.message;
      }
    });
  }
  function account(box, id, claude, family) {
    if (id === 'gemini') {
      const input = make(box, 'input');
      input.type = 'password';
      input.autocomplete = 'off';
      input.placeholder = 'API-sleutel uit Google AI Studio';
      input.setAttribute('aria-label', 'Gemini API-sleutel');
      const help = make(box, 'a', 'API-sleutel beheren ↗');
      help.href = 'https://aistudio.google.com/apikey';
      help.rel = 'noreferrer';
      help.target = '_blank';
      button(box, 'Sleutel controleren en opslaan', async () => {
        const key = input.value.trim();
        if (!key) throw Error('Vul eerst je Gemini-sleutel in.');
        input.value = '';
        await post({ op: 'gemini', key });
        await cards();
      });
      return;
    }
    if (id === 'claude') {
      if (!claude.installed || !claude.linked) {
        button(
          box,
          claude.installed ? 'Aanmelden bij Claude' : 'Claude Code installeren met WinGet',
          async () => {
            note(
              claude.installed
                ? 'Rond de aanmelding af in je browser.'
                : 'Windows installeert Claude Code…',
            );
            await act(claude.installed ? 'claude-login' : 'claude-install');
            await cards();
          },
        );
      }
      if (claude.linked) fable(box, claude.models);
      return;
    }
    const ready = state.setup[id];
    const linked = id === 'pilot' && family?.linked;
    if (linked && !family.enabled) make(box, 'p', family.detail);
    const key = ready ? 'login-' + id : id === 'pilot' ? 'install-extras' : 'install-codex';
    const b = button(
      box,
      ready ? linked ? 'Account wisselen' : 'Aanmelden in de browser' : 'Onderdelen installeren',
      async () => {
        await post({ op: 'providerSetup', key });
        update(await act('status'));
      },
    );
    b.disabled = state.setup.busy;
  }
  async function cards() {
    const seq = ++revision,
      root = el('uvCards');
    const list = state.settings.providers;
    const scan = list.includes('claude') ? act('claude-scan') : null;
    const service = list.some((id) => id !== 'claude') ? post({ op: 'fleet' }) : null;
    root.replaceChildren();
    if (!list.length) {
      make(root, 'p', 'Geen van de vier online diensten gekozen. Je kunt later alsnog inloggen.');
      return;
    }
    const panels = new Map();
    for (const id of list) {
      const box = make(root, 'details');
      box.dataset.account = id;
      const heading = make(box, 'summary', names[id] + ' · controleren…');
      panels.set(id, { box, heading });
    }
    const [a, b] = await Promise.allSettled([scan, service]);
    if (seq !== revision || !win.open) return;
    const c = a.value || { models: [], installed: state.installed, status: 'Opnieuw controleren' };
    const fleet = b.value;
    for (const id of list) {
      const { box, heading } = panels.get(id);
      const isC = id === 'claude';
      const f = isC ? c : fleet?.families.find((x) => x.id === id);
      heading.textContent = names[id] + ' · ' + (f?.status || 'Controleer je verbinding');
      const live = isC
        ? c.models.map((m) => m.label + (m.once ? ' (per keer)' : ''))
        : f?.models || [];
      make(
        box,
        'p',
        live.length ? 'Herkend door Universe · ' + live.join(', ') : 'Nog geen herkende modellen.',
      );
      const raw = isC ? c.offered : fleet?.discovered?.[id];
      if (raw?.length) {
        const all = make(box, 'details');
        make(all, 'summary', 'Door de dienst gemeld (' + raw.length + ')');
        make(all, 'p', raw.join(', '));
        make(
          all,
          'small',
          'De dienst kan ook varianten tonen waarvoor je geen toegang of tegoed hebt.',
        );
      }
      account(box, id, c, f);
    }
  }
  function manage() {
    form.hidden = true;
    links.hidden = false;
    el('uvExit').hidden = false;
    el('uvTitle').textContent = 'Je AI’s koppelen';
    update(state);
    return cards();
  }
  async function open(force = false) {
    const info = await act('status');
    if (!force && !info.first) return;
    state = info;
    note();
    if (!win.open) win.showModal();
    if (state.first) showForm();
    else await manage();
    win.scrollTop = 0;
  }
  form.onchange = showClaude;
  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    note();
    try {
      const items = { local: read('lokaal')[0], providers: read('ai'), allowed: read('variant') };
      if (items.providers.includes('claude') && !items.allowed.length)
        throw Error('Kies minstens één Claude-model of zet Claude uit.');
      state = await act('save', { items });
      win.scrollTop = 0;
      await manage();
    } catch (e) {
      note(e.message, true);
    } finally {
      button.disabled = false;
    }
  };
  bind(el('uvAll'), () => {
    form.querySelectorAll('[name=ai]').forEach((x) => (x.checked = true));
    showClaude();
  });
  bind(el('uvCheck'), async () => {
    update(await act('status'));
    await cards();
  });
  bind(el('uvBack'), showForm);
  bind(el('uvStop'), async () => {
    update(await act('stop'));
  });
  bind(el('uvDownload'), async () => {
    update(await act('download'));
  });
  for (const id of ['uvExit', 'uvDone']) bind(el(id), () => win.close());
  win.oncancel = (e) => {
    if (state?.first) e.preventDefault();
  };
  win.onclose = () => {
    clearTimeout(timer);
    revision++;
    el('uvCards').replaceChildren();
    window.dispatchEvent(new Event('universe:setup-closed'));
  };
  window.addEventListener('universe:setup', async ({ detail: id }) => {
    if (id !== 'local' && !Object.hasOwn(names, id)) return;
    try {
      await open(true);
      if (!win.open) return;
      if (state.first || (id !== 'local' && !state.settings.providers.includes(id))) {
        if (form.hidden) showForm();
        const choice =
          id === 'local'
            ? form.querySelector('[name=lokaal]')
            : form.querySelector('[name=ai][value="' + id + '"]');
        choice.focus();
        if (id !== 'local')
          note('Vink ' + names[id] + ' aan en sla je keuze op om verder te gaan.');
        return;
      }
      const box =
        id === 'local'
          ? el('uvDownload').closest('details')
          : el('uvCards').querySelector('[data-account="' + id + '"]');
      if (box) {
        box.open = true;
        box.querySelector('summary').focus();
        box.scrollIntoView({ block: 'nearest' });
      }
    } catch (e) {
      if (win.open) note(e.message, true);
      else window.alert(e.message);
    }
  });
  const link = document.createElement('button');
  link.id = 'uvOpen';
  link.title = 'AI instellen';
  link.setAttribute('aria-label', link.title);
  link.className = 'amNav';
  link.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h6m4 0h6M4 17h3m4 0h9M10 4v6m-3 4v6"/></svg><span>AI instellen</span>';
  el('atlasRail').querySelector('.growSpace').before(link);
  link.type = 'button';
  link.onclick = () => open(true).catch((e) => window.alert(e.message));
  open().catch((e) => {
    link.title = 'AI instellen · ' + e.message;
  });
})();
