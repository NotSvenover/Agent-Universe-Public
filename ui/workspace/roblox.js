(() => {
  const el = (id) => document.getElementById(id);
  const win = el('rbWindow'),
    place = el('rbPlace'),
    select = el('rbTool'),
    model = el('rbModel');
  if (!win || !el('atlasRail') || location.hash === '#live-verbeteren') return;
  let state,
    ticket,
    working = false;
  const mode = () => win.querySelector('[name=rbAccess]:checked').value;
  const block = {
    name: 'Voorbeeldblok',
    shape: 'Block',
    pos: [0, 5, 0],
    size: [8, 1, 6],
    rgb: [80, 160, 240],
  };
  function note(text, error = false) {
    el('rbNotice').textContent = text;
    el('rbNotice').classList.toggle('uvWarn', error);
  }
  function busy(value) {
    working = value;
    for (const node of win.querySelectorAll('button,textarea,select,input')) {
      if (node.id !== 'rbClose' && node.id !== 'rbExit') node.disabled = value;
    }
    if (!value) {
      el('rbPlan').disabled = !model.value;
      el('rbPart').disabled = mode() !== 'build';
    }
  }
  async function post(key, data = {}) {
    const res = await fetch(location.pathname + '/action', {
      method: 'POST',
      body: JSON.stringify({ op: 'studio', key, ...data }),
    });
    const reply = await res.json();
    if (!res.ok) throw Error(reply);
    return reply;
  }
  function bind(button, fn) {
    button.type = 'button';
    button.onclick = async (e) => {
      e.stopPropagation();
      if (working && button.id !== 'rbClose') return;
      busy(true);
      note('Even geduld…');
      try {
        await fn();
      } catch (e) {
        note(e.message, true);
      } finally {
        busy(false);
      }
    };
  }
  function describe() {
    const item = state.tools.find((t) => t.name === select.value);
    if (!item) return;
    el('rbDescription').textContent =
      (item.read ? 'Lezen · ' : 'Akkoord vereist · ') + item.description;
    el('rbSchema').textContent = JSON.stringify(item.schema, null, 2);
    const fields = (item.schema.required || []).filter(
      (k) => !['studio_id', 'datamodel_type'].includes(k),
    );
    el('rbArgs').value = JSON.stringify(Object.fromEntries(fields.map((k) => [k, null])), null, 2);
  }
  function draw(data) {
    state = data;
    ticket = null;
    el('rbConsent').hidden = true;
    el('rbWork').hidden = !state.connected;
    el('rbClose').hidden = !state.connected;
    el('rbConnect').textContent = state.connected ? 'Vensters vernieuwen' : 'Verbinden';
    place.replaceChildren(new Option('Kies een venster…', ''));
    for (const s of state.studios)
      place.add(new Option(s.name + (s.mode ? ' · ' + s.mode : ''), s.id));
    const sorted = [...state.models].sort(
      (a, b) => Number(b.includes('Coder')) - Number(a.includes('Coder')),
    );
    model.replaceChildren(...sorted.map((m) => new Option(m, m)));
    if (!sorted.length)
      model.add(new Option('Download eerst lokale modellen via AI instellen', ''));
    select.replaceChildren(...state.tools.map((t) => new Option(t.name, t.name)));
    if (state.tools.some((t) => t.name === 'get_studio_state')) select.value = 'get_studio_state';
    el('rbAdvanced').textContent = 'Studio-functies (' + state.tools.length + ')';
    describe();
    el('rbOutput').textContent = '';
    el('rbImage').hidden = true;
    note(
      !state.connected
        ? 'Geen verbinding.'
        : state.studios.length
          ? 'Kies je plaats voordat je verdergaat.'
          : 'Geen vensters gevonden. Open een plaats en vernieuw.',
    );
  }
  function result(reply) {
    const p = reply.proposal;
    el('rbOutput').textContent = '';
    el('rbImage').hidden = true;
    if (p) {
      ticket = p.ticket;
      el('rbPreview').textContent = [p.studio, p.tool, JSON.stringify(p.arguments, null, 2)].join(
        '\n\n',
      );
      el('rbConsent').hidden = false;
      el('rbWork').hidden = true;
      note('Akkoord nodig voor ' + p.tool);
      el('rbPreview').focus();
      return;
    }
    el('rbOutput').textContent = reply.result || 'De opdracht is verwerkt.';
    if (reply.image) {
      el('rbImage').src = reply.image;
      el('rbImage').hidden = false;
    }
    note('Resultaat');
    el('rbOutput').focus();
  }
  async function action(key, more = {}) {
    if (!place.value) throw Error('Kies eerst het juiste Studio-venster.');
    const items = { studio: place.value, mode: mode(), ...more };
    const data = key === 'plan' ? { model: model.value, task: el('rbTask').value } : {};
    result(await post(key, { items, ...data }));
  }
  async function decide(approved) {
    const id = ticket;
    ticket = null;
    el('rbConsent').hidden = true;
    el('rbWork').hidden = false;
    result(await post('decide', { id, approved }));
  }
  select.onchange = describe;
  win.querySelectorAll('[name=rbAccess]').forEach((x) => (x.onchange = () => busy(false)));
  place.onchange = () => {
    el('rbOutput').textContent = '';
    el('rbImage').hidden = true;
    note(place.selectedOptions[0].textContent);
  };
  bind(el('rbConnect'), async () => draw(await post('connect')));
  bind(el('rbClose'), async () => draw(await post('close')));
  bind(el('rbRead'), () => action('tool', { name: 'search_game_tree', args: { max_depth: 3 } }));
  bind(el('rbPart'), () => action('tool', { name: 'build_parts', args: { parts: [block] } }));
  bind(el('rbPlan'), () => action('plan'));
  bind(el('rbSubmit'), () => {
    let args;
    try {
      args = JSON.parse(el('rbArgs').value);
    } catch {
      throw Error('Ongeldige JSON. Controleer aanhalingstekens en komma’s.');
    }
    return action('tool', { name: select.value, args });
  });
  bind(el('rbYes'), () => decide(true));
  bind(el('rbNo'), () => decide(false));
  el('rbExit').onclick = () => win.close();
  win.onclose = () => {
    ticket = null;
    post('close').catch(() => {});
    win.querySelector('[value=read]').checked = true;
    el('rbOutput').textContent = '';
    el('rbPreview').textContent = '';
    el('rbTask').value = '';
    el('rbImage').removeAttribute('src');
    el('rbImage').hidden = true;
  };
  const link = document.createElement('button');
  link.id = 'rbOpen';
  link.title = 'Roblox Studio';
  link.setAttribute('aria-label', link.title);
  link.className = 'amNav';
  link.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 2 16 4-4 16L2 18z M10 9l5 1-1 5-5-1z"/></svg><span>Roblox Studio</span>';
  el('atlasRail').querySelector('.growSpace').before(link);
  bind(link, async () => {
    win.showModal();
    draw(await post('status'));
  });
})();
