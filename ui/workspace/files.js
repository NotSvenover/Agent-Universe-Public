window.projectDesk = (() => {
  const icons = {
    layers: 'M3 7l9-4 9 4-9 4z M3 12l9 4 9-4 M3 17l9 4 9-4',
    files: 'M3 19V5h7l3 3h8v11z M3 11h18',
    ask: 'M4 4H20V17H11L6 21V17H4z M10 9a2 2 0 1 1 3 1.7L12 12 M12 14h.01',
    page: 'M5 3h9l5 5v13H5z M14 3v6h5 M9 13h6 M9 17h4',
  };
  const icon = (k) =>
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + icons[k] + '"/></svg>';
  const desk = $('#sourceDesk'),
    picks = new Map(),
    interviews = new Set();
  const modeNames = { all: 'Iedereen', auto: 'Slim', one: 'Eén AI', offline: 'Lokaal' };
  const modes = () => routeSettings.crew || {};
  const pref = (r) =>
    modes()[r] || modes().default || { mode: 'all', access: 'always', interview: 'auto' };
  const picked = (r) => {
    if (!picks.has(r)) picks.set(r, { scope: '', label: '', selection: [] });
    return picks.get(r);
  };
  const selected = (r) => ({
    scope: picked(r).scope,
    selection: [...picked(r).selection],
    interview: interviews.has(r),
    intent: $('#chatIntent').value,
  });
  $('#message').insertAdjacentHTML('beforebegin', '<div id="deskPicks"></div>');
  $('#message').insertAdjacentHTML(
    'afterend',
    '<div id="deskBar"><button type="button" id="teamPicker" title="Team en modelkeuze">' +
      icon('layers') +
      '<span>Iedereen</span></button><button type="button" id="deskOpen">' +
      icon('files') +
      'Bestanden</button><button type="button" id="askFirst" aria-pressed="false" title="Laat Universe eerst gerichte vragen stellen">' +
      icon('ask') +
      'Interview</button></div>',
  );
  $('#deskBar').append($('#chatIntent'));
  $('#teamPicker').onclick = () =>
    window.openNetwork ? openNetwork('team') : $('#showNet').click();
  $('#askFirst').onclick = () => {
    const r = focused;
    if (pref(r).interview === 'always') return window.openNetwork?.('team');
    if (interviews.has(r)) interviews.delete(r);
    else interviews.add(r);
    controls(r);
    $('#message').focus();
  };
  function controls(r) {
    const cur = picked(r),
      options = pref(r);
    $('#teamPicker span').textContent = modeNames[options.mode] || 'Iedereen';
    $('#askFirst').setAttribute(
      'aria-pressed',
      interviews.has(r) || options.interview === 'always',
    );
    $('#deskOpen').hidden = !job()?.project;
    $('#deskOpen').toggleAttribute('data-picked', !!(cur.scope || cur.selection.length));
    const holder = $('#deskPicks');
    holder.replaceChildren();
    function chip(label, remove) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label + ' ×';
      b.onclick = () => {
        remove();
        controls(r);
      };
      holder.append(b);
    }
    if (cur.scope) chip('Map · ' + cur.label, () => picks.delete(r));
    cur.selection.forEach((n) =>
      chip(n, () => (cur.selection = cur.selection.filter((x) => x !== n))),
    );
  }
  function reset(r) {
    picked(r).selection = [];
    interviews.delete(r);
    if (r === focused) controls(r);
  }
  async function permission(r, edit, universe = false) {
    if (!edit) return true;
    const access = pref(r).access;
    if (access === 'read') {
      seen.set(r, 'Alleen lezen staat aan. Pas de toegang aan in AI-netwerk → Team.');
      $('#chatNotice').textContent = seen.get(r);
      return false;
    }
    return (
      access === 'always' ||
      (await decision(
        'toAgent',
        'Bestanden wijzigen?',
        'Universe mag voor deze opdracht schrijven in ' +
          (universe ? 'Agent Universe zelf' : picked(r).label || 'de projectmap') +
          '.',
        'Toestaan',
      ))
    );
  }
  async function post(data) {
    const res = await fetch(url + '/action', { method: 'POST', body: JSON.stringify(data) });
    const result = await res.json();
    if (!res.ok) throw Error(result);
    return result;
  }
  let owner = '',
    scope = '',
    current = null,
    files = [],
    folders = [],
    counter = 0,
    access = 'read',
    busy = false;
  function note(text, error = false) {
    $('#sdStatus').textContent = text;
    $('#sdStatus').classList.toggle('bad', error);
  }
  const unsaved = () => $('#sdText').value !== (current?.text || '');
  const safe = () =>
    !busy && (!unsaved() || confirm('Je hebt nog niet opgeslagen. Wijzigingen verwerpen?'));
  async function call(key, items = {}) {
    return post({ op: 'fileAction', id: owner, key, items: { scope, ...items } });
  }
  function changeButtons() {
    $('#sdInclude').disabled = !current || unsaved() || busy;
    $('#sdInclude').textContent =
      current && picked(owner).selection.includes(current.name)
        ? 'Uit gesprek halen'
        : 'Bij gesprek voegen';
    $('#sdSave').disabled = access === 'read' || !$('#sdName').value.trim() || !unsaved() || busy;
    $('#sdNew').disabled = access === 'read' || busy;
    $('#sdText').readOnly = access === 'read' || busy;
    $('#sdName').readOnly = !!current || busy || access === 'read';
    $('#sdFolder').disabled = busy;
  }
  function select(file) {
    current = file;
    $('#sdName').value = file?.name || '';
    $('#sdText').value = file?.text || '';
    changeButtons();
    paintList();
  }
  function paintList() {
    const q = $('#sdFilter').value.toLowerCase(),
      visible = files.filter((f) => f.name.toLowerCase().includes(q));
    $('#sdPick').innerHTML =
      visible
        .map(
          (f, i) =>
            '<button data-file="' +
            i +
            '" aria-current="' +
            (f.name === current?.name) +
            '">' +
            icon('page') +
            '<span>' +
            esc(f.name) +
            '</span></button>',
        )
        .join('') || '<small>Geen passende tekst- of codebestanden.</small>';
    $('#sdPick').onclick = async (e) => {
      const b = e.target.closest('[data-file]');
      if (!b || !safe()) return;
      const seq = ++counter;
      try {
        const f = await call('read', { name: visible[+b.dataset.file].name });
        if (seq !== counter) return;
        if (!f) throw Error('Bestand ontbreekt. Open de map opnieuw.');
        select(f);
        note('Dit bestand blijft lokaal tot je het met het gekozen team deelt of laat bewerken.');
      } catch (e) {
        if (seq === counter) note(e.message, true);
      }
    };
  }
  function paintFolders() {
    const picker = $('#sdFolder');
    picker.replaceChildren(new Option('Projectmap', ''));
    for (const g of folders) picker.add(new Option(g.path, g.id));
    picker.value = scope;
    const area = $('#sdGrants');
    area.replaceChildren();
    for (const g of folders) {
      const p = document.createElement('p'),
        b = document.createElement('button');
      p.textContent = g.path + ' ';
      b.textContent = 'Ontkoppelen';
      b.onclick = async () => {
        if (!safe()) return;
        try {
          await call('disconnect', { scope: g.id });
          if (scope === g.id) {
            scope = '';
            picks.delete(owner);
          }
          await reload();
        } catch (e) {
          note(e.message, true);
        }
      };
      p.append(b);
      area.append(p);
    }
  }
  async function reload() {
    const seq = ++counter;
    files = [];
    select(null);
    note('Werkmap openen…');
    try {
      const d = await call('list');
      if (seq !== counter) return;
      files = d.files;
      folders = d.folders;
      access = d.access;
      const choice = picked(owner);
      if (choice.scope !== scope) {
        choice.selection = [];
        choice.scope = scope;
      }
      choice.label =
        folders
          .find((f) => f.id === scope)
          ?.path.split(/[\\/]/)
          .at(-1) || '';
      controls(owner);
      $('#sdAccess').textContent = {
        always: 'Altijd aanpassen',
        ask: 'Eerst vragen',
        read: 'Alleen lezen',
      }[access];
      paintFolders();
      select(null);
      note(
        files.length +
          ' bestanden · ' +
          (scope
            ? 'Deze map blijft actief in dit gesprek tot je een andere kiest.'
            : 'Kies een bestand of maak er een aan.'),
      );
    } catch (e) {
      if (scope && seq === counter) {
        scope = '';
        picks.delete(owner);
        await reload();
      }
      note(e.message, true);
    }
  }
  async function openReference(name) {
    if(desk.open || !focused) return;
    const target = focused;
    owner = target;
    scope = picked(target).scope;
    $('#sdFilter').value = name;
    $('#sdPath').value = '';
    $('#sdLinkBox').hidden = true;
    desk.showModal();
    await reload();
    if (!desk.open || target !== focused || owner !== target) return;
    const i=files.filter(f=>f.name.toLowerCase().includes(name.toLowerCase())).findIndex(f=>f.name===name);
    if(i < 0) return note('Dit bestand staat niet in de gekozen map.', true);
    $('#sdPick').querySelector('[data-file="'+i+'"]')?.click();
  }
  $('#deskOpen').onclick = () => {
    owner = focused;
    scope = picked(owner).scope;
    $('#sdFilter').value = '';
    $('#sdPath').value = '';
    $('#sdLinkBox').hidden = true;
    desk.showModal();
    reload();
  };
  desk.oncancel = (e) => {
    if (!safe()) e.preventDefault();
  };
  desk.onclose = () => {
    counter++;
    $('#sdText').value = '';
    $('#sdPath').value = '';
    current = null;
  };
  $('#sdExit').onclick = () => {
    if (safe()) desk.close();
  };
  $('#sdLink').onclick = () => ($('#sdLinkBox').hidden = !$('#sdLinkBox').hidden);
  $('#sdFolder').onchange = (e) => {
    if (safe()) {
      scope = e.target.value;
      reload();
    } else e.target.value = scope;
  };
  $('#sdAdd').onclick = async () => {
    if (!safe()) return;
    try {
      const grants = await call('connect', { path: $('#sdPath').value.trim() });
      scope = grants.at(-1).id;
      $('#sdPath').value = '';
      $('#sdLinkBox').hidden = true;
      await reload();
    } catch (e) {
      note(e.message, true);
    }
  };
  $('#sdFilter').oninput = paintList;
  $('#sdText').oninput = $('#sdName').oninput = changeButtons;
  $('#sdNew').onclick = () => {
    if (!safe()) return;
    counter++;
    select(null);
    $('#sdName').focus();
    note('Gebruik een relatief pad zoals src/main.py. Nieuwe submappen worden vanzelf gemaakt.');
  };
  $('#sdInclude').onclick = () => {
    if (!current || unsaved()) return;
    const pick = picked(owner),
      name = current.name;
    if (pick.selection.includes(name)) pick.selection = pick.selection.filter((n) => n !== name);
    else if (pick.selection.length >= 6) return note('Kies maximaal zes bestanden.', true);
    else pick.selection.push(name);
    controls(owner);
    changeButtons();
    note('Geselecteerd voor je volgende bericht · ' + pick.selection.length + ' van 6');
  };
  $('#sdSave').onclick = async () => {
    if (busy) return;
    const name = $('#sdName').value.trim(),
      text = $('#sdText').value;
    busy = true;
    changeButtons();
    try {
      const result = await call('save', { name, text, hash: current?.hash ?? null });
      current = { name, text, hash: result.files[0].hash };
      if (!files.some((f) => f.name === name)) files.push({ name });
      $('#sdFilter').value = '';
      select(current);
      note('Opgeslagen · ' + name + (result.backup ? ' · Vorige versie lokaal bewaard.' : ''));
    } catch (e) {
      note(e.message, true);
    } finally {
      busy = false;
      changeButtons();
    }
  };
  function attemptDetails(attempts) {
    const groups = new Map();
    for (const {model, reason} of attempts) {
      if (!groups.has(reason)) groups.set(reason, []);
      groups.get(reason).push(model);
    }
    return [...groups].map(([reason, models]) =>
      '<p>' + esc(reason) + ' · ' + models.length +
      (models.length === 1 ? ' poging' : ' pogingen') +
      '<br>' + esc([...new Set(models)].join(', ')) + '</p>'
    ).join('');
  }
  function trace(j) {
    if (!j.council) return '';
    const done = j.team.filter((a) => a.state === 'Klaar').length,
      skipped = j.team.filter((a) => a.state === 'Overgeslagen').length;
    const header =
      j.state === 'Klaar'
        ? done + (done === 1 ? ' bijdrage' : ' bijdragen') + ' · ' + j.team.at(-1).model
        : j.council.phase + ' · ' + done + '/' + j.team.length;
    return (
      '<details class="councilTrace"><summary>' +
      esc(header) +
      (j.council.daySkipped ? ' · Zonder Codex (dagbudget)' : '') +
      (skipped ? ' · ' + skipped + ' overgeslagen' : '') +
      '</summary><div class="traceMeter">' +
      j.team
        .map(
          (a) =>
            '<i class="' +
            (a.state === 'Klaar'
              ? 'completed'
              : a.state === 'Bezig'
                ? 'active'
                : a.state === 'Overgeslagen'
                  ? 'skipped'
                  : '') +
            '"></i>',
        )
        .join('') +
      '</div>' +
      j.team
        .map(
          (a) =>
            '<div class="traceItem"><strong>' +
            esc(a.name + ' · ' + a.model) +
            '</strong>' +
            esc(a.reason || a.state) +
            (a.stage === 1 && a.result ? '<p>' + esc(a.result) + '</p>' : '') +
            (a.attempts?.length
              ? attemptDetails(a.attempts)
              : '') +
            '</div>',
        )
        .join('') +
      '</details>'
    );
  }
  function intake(j) {
    if (j.state !== 'Wacht op jou' || !j.interview) return '';
    const rows = j.interview.questions;
    return (
      '<form id="intakeStep"><div class="interHead">' +
      icon('ask') +
      'Even afstemmen</div>' +
      rows
        .map(
          (q, i) =>
            '<fieldset><legend>' +
            esc(q.prompt) +
            '</legend><div class="choices">' +
            q.options
              .map(
                (s, k) =>
                  '<button type="button" data-choice="' +
                  i +
                  '-' +
                  k +
                  '" aria-pressed="false">' +
                  esc(s) +
                  '</button>',
              )
              .join('') +
            '</div>' +
            (q.id === 'intent'
              ? '<input type="hidden" name="' + q.id + '">'
              : '<textarea name="' +
                q.id +
                '" aria-label="' +
                esc(q.label) +
                '" rows="2" maxlength="1500" placeholder="Jouw antwoord…" required></textarea>') +
            '</fieldset>',
        )
        .join('') +
      '<output role="status"></output><button type="submit">Verder met mijn antwoorden ↗</button> <button type="button" data-cancel>Annuleren</button></form>'
    );
  }
  function attach(j) {
    const form = $('#intakeStep');
    if (!form || j.state !== 'Wacht op jou') return;
    const rows = j.interview.questions,
      holder = 'universe.intake.' + j.id;
    let values = {};
    try {
      values = JSON.parse(sessionStorage.getItem(holder) || '{}');
    } catch {}
    const repaint = () => {
      for (const q of rows) values[q.id] = form.elements.namedItem(q.id).value;
      form.querySelectorAll('[data-choice]').forEach((b) => {
        const [i, k] = b.dataset.choice.split('-');
        b.setAttribute('aria-pressed', values[rows[i].id] === rows[i].options[k]);
      });
      sessionStorage.setItem(holder, JSON.stringify(values));
    };
    for (const q of rows) form.elements.namedItem(q.id).value = values[q.id] || '';
    repaint();
    form.oninput = repaint;
    form.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-cancel')) {
        sessionStorage.removeItem(holder);
        action({ op: 'stop', id: j.id });
        return;
      }
      if (!b.dataset.choice) return;
      const [i, k] = b.dataset.choice.split('-');
      form.elements.namedItem(rows[i].id).value = rows[i].options[k];
      repaint();
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const button = form.querySelector('button[type=submit]'),
        display = form.querySelector('output');
      if (button.disabled) return;
      if (rows.some((q) => !values[q.id]?.trim())) {
        display.textContent = 'Vul alle antwoorden in of kies een optie.';
        return;
      }
      button.disabled = true;
      try {
        const edit = values.intent ? values.intent === 'Meteen bestanden aanpassen' : j.edit;
        if (edit && !j.approved && !(await permission(rootOf(j), true))) return;
        const extra = await dailyChoice(rootOf(j));
        if (!extra) return;
        await post({ op: 'respond', id: j.id, items: values, approved: edit, ...extra });
        sessionStorage.removeItem(holder);
        await load();
      } catch (e) {
        display.textContent = e.message;
      } finally {
        button.disabled = false;
      }
    };
  }
  return { controls, reset, selected, permission, trace, intake, attach, pref, openReference };
})();
