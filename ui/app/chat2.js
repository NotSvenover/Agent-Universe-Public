(() => {
  const d = $('#dialog'),
    field = $('#message'),
    body = document.body,
    positions = new Map(),
    caps = new Map();
  const btn = (key, text) => '<button type="button" id="cx' + key + '">' + text + '</button>';
  const options = (r) => window.chatOptions?.[r] || {};
  const option = (key, items) => action({ op: 'chatOption', key, id: focused, items });
  const add = (parent, html) => $(parent).insertAdjacentHTML('beforeend', html);
  add('#tabs', btn('Find', 'Zoeken') + btn('More', '•••'));
  $('#cxMore').setAttribute('aria-label', 'Gespreksopties');
  $('#tabs').insertAdjacentHTML(
    'afterend',
    '<div id="cxMenu" hidden>' +
      btn('Pin', 'Vastzetten') +
      btn('Archive', 'Archiveren') +
      btn('Copy', 'Gesprek dupliceren') +
      btn('Focus', 'Focusmodus') +
      '<label>Groepeer onder project<select id="cxFolder"></select></label></div><div id="cxQuery" hidden><input type="search" aria-label="Zoek in dit gesprek" placeholder="Zoek in dit gesprek"><small></small>' +
      btn('Next', 'Volgende') +
      btn('Close', 'Sluiten') +
      '</div>',
  );
  $('#cxMenu').insertAdjacentHTML(
    'beforeend',
    btn('Network', 'AI-netwerk') + btn('Update', 'Updates'),
  );
  $('#cxNetwork').onclick = () => openNetwork('team');
  $('#cxUpdate').onclick = () => $('#programButton').click();
  $('#cxMenu').append($('#rename'), $('#trash'));
  $('#cxMore').onclick = () => ($('#cxMenu').hidden = !$('#cxMenu').hidden);
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#cxMore,#cxMenu label')) $('#cxMenu').hidden = true;
  });
  $('#cxPin').onclick = () => option('pin', !options(focused).pin);
  $('#cxArchive').onclick = () => option('archive', !options(focused).archive);
  $('#cxFolder').onchange = (e) => option('collection', e.target.value);
  const branch = (key) => action({ op: 'branchChat', id: focused, key });
  $('#cxCopy').onclick = () => branch(job().id);
  $('#searchProjects').insertAdjacentHTML('afterend', btn('Archives', 'Archief'));
  let archive = false;
  $('#cxArchives').onclick = () => {
    archive = !archive;
    $('#cxArchives').textContent = archive ? 'Terug naar gesprekken' : 'Archief';
    sidebar();
  };
  const label = (j) => !!rootJob(rootOf(j))?.standalone;
  function list(rows, q) {
    const bins = new Map(),
      now = new Date();
    now.setHours(0, 0, 0, 0);
    const hit = new Set();
    if (q)
      for (const t of jobs)
        if ((t.task + '\n' + (t.team.at(-1)?.result || '')).toLowerCase().includes(q))
          hit.add(rootOf(t));
    for (const t of rows) {
      const r = rootOf(t),
        o = options(r),
        title = projectName(r);
      if (!!o.archive !== archive || (q && !title.toLowerCase().includes(q) && !hit.has(r)))
        continue;
      const date =
        t.created >= +now
          ? 'Vandaag'
          : t.created >= +now - 86400000
            ? 'Gisteren'
            : t.created >= +now - 6 * 86400000
              ? 'Afgelopen week'
              : 'Eerder';
      const group = o.pin
        ? 'Vastgezet'
        : !label(t)
          ? 'Projecten'
          : o.collection && rootJob(o.collection)
            ? 'Project · ' + projectName(o.collection)
            : date;
      if (!bins.has(group)) bins.set(group, []);
      bins
        .get(group)
        .push(
          '<button data-project="' +
            t.id +
            '" ' +
            (r === rootOf(job()) ? 'class="chosen" aria-current="true"' : '') +
            '><b>' +
            (t.state === 'Bezig' ? '● ' : '') +
            esc(title) +
            '</b></button>',
        );
    }
    const order = ['Vastgezet', 'Vandaag', 'Gisteren', 'Afgelopen week', 'Eerder', 'Projecten'];
    const rank = (k) => (order.includes(k) ? order.indexOf(k) : 6);
    const html =
      [...bins]
        .sort(([a], [b]) => rank(a) - rank(b))
        .map(([k, v]) => '<h4>' + esc(k) + '</h4>' + v.join(''))
        .join('') || '<p>Geen gesprekken gevonden</p>';
    if ($('#projectList').innerHTML !== html) $('#projectList').innerHTML = html;
  }
  const resize = () => {
    field.style.height = 'auto';
    field.style.height = Math.min(175, Math.max(46, field.scrollHeight)) + 'px';
  };
  field.rows = 1;
  field.addEventListener('input', resize);
  $('#message').insertAdjacentHTML('afterend', btn('Tools', 'Opties'));
  $('#cxTools').onclick = () => {
    const open = $('#deskBar').classList.toggle('expanded');
    $('#cxTools').setAttribute('aria-expanded', open);
  };
  $('#deskBar').prepend($('#teamPicker'), $('#cxTools'));
  $('#composer').insertAdjacentHTML('beforebegin', btn('Bottom', '↓ Nieuwste bericht'));
  $('#cxBottom').onclick = () => (d.scrollTop = d.scrollHeight);
  function scroll() {
    $('#cxBottom').hidden = d.scrollHeight - d.scrollTop - d.clientHeight < 100;
  }
  d.addEventListener('scroll', scroll, { passive: true });
  let match = 0;
  function find(move) {
    const box = $('#cxQuery input'),
      q = box.value.trim().toLowerCase();
    d.querySelectorAll('.cxHit').forEach((x) => x.classList.remove('cxHit'));
    if (q && (caps.get(focused) || 36) < threadJobs(focused).length) {
      caps.set(focused, threadJobs(focused).length);
      messagesKey = '';
      chatRender();
    }
    const hits = q
      ? [...d.querySelectorAll('.turn')].filter((el) => el.textContent.toLowerCase().includes(q))
      : [];
    match = hits.length ? (move ? (match + 1) % hits.length : 0) : 0;
    $('#cxQuery small').textContent = q ? (hits.length ? match + 1 : 0) + ' / ' + hits.length : '';
    if (hits.length) {
      hits[match].classList.add('cxHit');
      hits[match].scrollIntoView({ block: 'center' });
    }
  }
  $('#cxFind').onclick = () => {
    $('#cxQuery').hidden = false;
    $('#cxQuery input').focus();
  };
  $('#cxQuery input').oninput = () => find(false);
  $('#cxQuery input').onkeydown = (e) => {
    if (e.key === 'Enter') find(true);
  };
  $('#cxNext').onclick = () => find(true);
  $('#cxClose').onclick = () => {
    $('#cxQuery').hidden = true;
    $('#cxQuery input').value = '';
    find(false);
  };
  function layout(mode) {
    body.classList.toggle('cxWide', mode !== 'split');
    body.classList.toggle('cxFocus', mode === 'focus');
    localStorage.setItem('cx.layout', mode);
    $('#wide').textContent = mode === 'split' ? 'Volledig' : 'Naast brein';
    window.dispatchEvent(new Event('resize'));
  }
  const toggleLayout = () => layout(body.classList.contains('cxWide') ? 'split' : 'full');
  $('#cxFocus').onclick = () => layout(body.classList.contains('cxFocus') ? 'split' : 'focus');
  layout(localStorage.getItem('cx.layout') || 'split');
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('#cxQuery').hidden) $('#cxClose').click();
      else if (body.classList.contains('cxFocus')) layout('split');
      $('#cxMenu').hidden = true;
    }
    if (e.ctrlKey && e.key === 'f' && tab === 'chat' && job()) {
      e.preventDefault();
      panel(true);
      $('#cxFind').click();
    }
  });
  $('#sidePanel').insertAdjacentHTML(
    'afterbegin',
    '<div id="cxGrip" tabindex="0" role="separator" aria-label="Breedte gesprek" aria-orientation="vertical"></div>',
  );
  const grip = $('#cxGrip');
  function size(px, save) {
    const width = Math.round(Math.max(360, Math.min(innerWidth * 0.68, px)));
    $('main').style.setProperty('--dock', width + 'px');
    grip.setAttribute('aria-valuenow', width);
    if (save) localStorage.setItem('cx.width', width);
  }
  if (+localStorage.getItem('cx.width')) size(+localStorage.getItem('cx.width'));
  grip.onpointerdown = (e) => grip.setPointerCapture(e.pointerId);
  grip.onpointermove = (e) => {
    if (grip.hasPointerCapture(e.pointerId)) size(innerWidth - e.clientX);
  };
  grip.onpointerup = (e) => size(innerWidth - e.clientX, true);
  grip.onkeydown = (e) => {
    if (['ArrowRight', 'ArrowLeft'].includes(e.key))
      size($('#sidePanel').offsetWidth + (e.key === 'ArrowRight' ? -24 : 24), true);
  };
  window.addEventListener('resize', () => {
    if (+localStorage.getItem('cx.width')) size(+localStorage.getItem('cx.width'));
  });
  function activity(t) {
    const active = t.state === 'Bezig',
      rows = (t.council?.workers || t.team).filter(
        (a) => !['Overgeslagen', 'Wacht'].includes(a.state),
      );
    const summary = active
      ? t.council?.phase || 'Universe werkt aan je vraag'
      : t.state === 'Klaar'
        ? 'Activiteit'
        : t.state;
    return (
      '<details class="cxActivity"><summary>' +
      esc(summary) +
      '</summary>' +
      rows
        .map(
          (a) =>
            '<div>' +
            esc(a.name) +
            ' · ' +
            esc(a.model) +
            ' · ' +
            esc(a.state === 'Bezig' && active ? a.activity || a.state : a.state) +
            '</div>',
        )
        .join('') +
      (t.council?.eco ? '<small>Eco · ' + esc(t.council.eco.reason) + '</small>' : '') +
      (window.projectDesk?.trace(t) || '') +
      progressClock(t) +
      '</details>' +
      updateMeter(t)
    );
  }
  function answer(t, value) {
    if (t.state === 'Bezig') return t.partialAnswer || '';
    if (t.state === 'Fout' && /json|find.{1,15}replace|schema|syntaxerror/i.test(value))
      return 'Universe kon het antwoord niet verwerken. Controleer de bestanden voordat je het opnieuw probeert.';
    if (t.state === 'Fout') {
      const issue = /timeout|timed out|tijdslimiet/i.test(value)
        ? 'Het model antwoordde te laat.'
        : /fetch failed|ECONN|offline|netwerk/i.test(value)
          ? 'De verbinding viel weg.'
          : /rate.limit|quota|429/i.test(value)
            ? 'De dienst heeft zijn limiet bereikt.'
            : '';
      if (issue)
        return (
          issue + ' De opdracht is niet afgerond. Controleer de activiteit en probeer het opnieuw.'
        );
    }
    return value;
  }
  function changes(t) {
    const c = t.council;
    if (!Array.isArray(c?.changed) || !c.changed.length) return '';
    return (
      '<details class="cxChanges"><summary>Bestanden · ' +
      c.changed.length +
      '</summary>' +
      c.changed
        .map(
          (name, i) =>
            '<div>' +
            esc(c.fileKinds?.[i] || 'Bestand') +
            ' · ' +
            (c.revisions?.[i]
              ? '<button data-compare="' + i + '">' + esc(name) + '</button>'
              : esc(name)) +
            '</div>',
        )
        .join('') +
      '<p>' +
      esc(c.verification || 'Geen testverslag beschikbaar.') +
      '</p></details>'
    );
  }
  function actions(t) {
    const vote = localStorage.getItem('cx.vote.' + t.id);
    return (
      changes(t) +
      '<div class="cxActions"><button data-copy="' +
      t.id +
      '">Kopieer</button><button data-retry>Opnieuw</button><button data-fork>Vertak</button>' +
      (['Gepauzeerd', 'Fout'].includes(t.state) && t.id === id
        ? '<button data-continue>Hervat</button>'
        : '') +
      ['Goed', 'Matig']
        .map(
          (v, i) =>
            '<button aria-label="' +
            v +
            '" aria-pressed="' +
            (vote === v) +
            '" data-vote="' +
            v +
            '">' +
            (i ? '−' : '+') +
            '</button>',
        )
        .join('') +
      '</div>'
    );
  }

  function decorate(el, r, turns) {
    const history = rootJob(r)?.branchHistory || [];
    if (history.length)
      el.insertAdjacentHTML(
        'afterbegin',
        '<details class="cxPrior"><summary>Eerder gesprek · ' +
          history.length +
          ' berichten</summary>' +
          history
            .map(
              (x) =>
                '<div class="turn mine">' +
                esc(x.task) +
                '</div><div class="turn">' +
                chatMarkup(x.answer) +
                '</div>',
            )
            .join('') +
          '</details>',
      );
    const n = caps.get(r) || 36;
    if (turns.length > n) {
      el.insertAdjacentHTML('afterbegin', btn('Earlier', 'Eerdere berichten laden'));
      $('#cxEarlier').onclick = () => {
        const old = el.scrollHeight;
        caps.set(r, n + 36);
        messagesKey = '';
        chatRender();
        el.scrollTop += el.scrollHeight - old;
      };
    }
    el.querySelectorAll('.mine[data-turn]').forEach((x) =>
      x.insertAdjacentHTML(
        'beforeend',
        '<button data-edit title="Bewerken" aria-label="Bewerken">' + glyph('rename') + '</button>',
      ),
    );
    if (rootJob(r)?.project)
      for (const link of el.querySelectorAll('.answerBody :not(pre)>code')) {
        const path = link.textContent;
        if (!/^(?:[\w-]+\/)*[\w-]+\.[\w]{1,10}$/.test(path)) continue;
        const button = document.createElement('button');
        button.textContent = path;
        button.title = 'Open in de gekozen map';
        button.onclick = () => window.projectDesk.openReference(path);
        link.replaceWith(button);
      }
    const icons = {
      'data-copy': 'M8 8H20V21H8Z M16 5V3H4V16H5',
      'data-retry': 'M4 10A8 8 0 1 1 5 17M4 4V10H10',
      'data-fork': 'M6 4V20M6 15Q18 15 18 5M15 8L18 5L21 8',
      'data-vote': 'M7 10L11 4Q15 1 14 9H20Q22 9 21 13L19 19Q19 20 17 20H7ZM3 10H7V20H3Z',
    };
    for (const b of el.querySelectorAll('.cxActions button')) {
      const k = Object.keys(icons).find((k) => b.hasAttribute(k));
      if (!k) continue;
      b.title = b.dataset.vote || b.textContent;
      b.setAttribute('aria-label', b.title);
      b.innerHTML =
        '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path ' +
        (b.dataset.vote === 'Matig' ? 'transform="rotate(180 12 12)"' : '') +
        ' d="' +
        icons[k] +
        '"/></svg>';
    }
    requestAnimationFrame(scroll);
  }
  d.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const t = jobs.find((x) => x.id === b.closest('[data-turn]')?.dataset.turn);
    if (b.hasAttribute('data-code') || b.hasAttribute('data-copy')) {
      const text =
        b.closest('.snippet')?.querySelector('code').textContent ||
        b.closest('.turn')?.querySelector('.answerBody').innerText ||
        '';
      try {
        await navigator.clipboard.writeText(text);
        b.textContent = 'Gekopieerd';
      } catch {
        b.textContent = 'Kopiëren mislukt';
      }
      return;
    }
    if (!t) return;
    if (b.dataset.compare) {
      const r = focused,
        name = t.council.changed[Number(b.dataset.compare)],
        scope = t.folder || '';
      const call = async (key, items) => {
        const res = await fetch(url + '/action', {
          method: 'POST',
          body: JSON.stringify({ op: 'fileAction', id: r, key, items: { ...items, scope } }),
        });
        const result = await res.json();
        if (!res.ok) throw Error(result);
        return result;
      };
      try {
        const { current, previous } = await call('compare', { name, turn: t.id });
        if (r !== focused) return;
        const pop = document.createElement('dialog');
        pop.className = 'cxDiff';
        pop.innerHTML =
          '<h3>' +
          esc(name) +
          '</h3><div><section><strong>Voor</strong><pre>' +
          esc(previous ?? 'Nieuw bestand') +
          '</pre></section><section><strong>Na</strong><pre>' +
          esc(current.text) +
          '</pre></section></div><form method="dialog"><button value="close">Sluiten</button>' +
          (previous !== null ? '<button value="restore">Vorige versie herstellen</button>' : '') +
          '</form>';
        body.append(pop);
        pop.showModal();
        await new Promise((resolve) => (pop.onclose = resolve));
        pop.remove();
        if (
          pop.returnValue === 'restore' &&
          focused === r &&
          (await decision(
            'rename',
            'Vorige versie herstellen?',
            name + ' wordt teruggezet. De huidige versie wordt eerst bewaard.',
            'Herstellen',
          ))
        ) {
          await call('save', { name, text: previous, hash: current.hash });
          b.textContent = name + ' · Hersteld';
        }
      } catch (error) {
        await decision('toChat', 'Versie vergelijken', error.message, 'Sluiten');
      }
      return;
    }
    if (b.hasAttribute('data-fork')) return branch(t.id);
    if (b.hasAttribute('data-continue')) return action({ op: 'resume', id: t.id });
    if (b.dataset.vote) {
      const key = 'cx.vote.' + t.id;
      if (localStorage.getItem(key) === b.dataset.vote) localStorage.removeItem(key);
      else localStorage.setItem(key, b.dataset.vote);
      b.parentElement
        .querySelectorAll('[data-vote]')
        .forEach((x) =>
          x.setAttribute('aria-pressed', String(x.dataset.vote === localStorage.getItem(key))),
        );
      return;
    }
    if (b.hasAttribute('data-edit') || b.hasAttribute('data-retry')) {
      const r = focused;
      if (
        field.value.trim() &&
        !(await decision(
          'toChat',
          'Concept vervangen?',
          'Je huidige concept wordt vervangen door het eerdere bericht.',
          'Vervang',
        ))
      )
        return;
      if (focused !== r) return;
      field.value = t.task;
      field.dispatchEvent(new Event('input'));
      field.focus();
      if (t.media?.length)
        $('#chatNotice').textContent = 'Voeg de oorspronkelijke bijlagen opnieuw toe.';
      else if (
        b.hasAttribute('data-retry') &&
        !$('#sendChat').disabled &&
        !t.edit &&
        !t.selfEdit &&
        !t.studio &&
        !staged(r).length
      ) {
        $('#chatIntent').value = 'ask';
        $('#composer').requestSubmit();
      }
    }
  });
  function paint(r) {
    const o = options(r);
    const pref = window.projectDesk?.pref(r);
    $('#cxFocus').textContent = body.classList.contains('cxFocus')
      ? 'Focus afsluiten'
      : 'Focusmodus';
    $('#cxTools').title =
      'Bestanden, interview, Studio en actie · Eco ' +
      ({ on: 'aan', off: 'uit', auto: 'automatisch' }[pref?.eco] || 'automatisch');
    $('#cxPin').textContent = o.pin ? 'Losmaken' : 'Vastzetten';
    $('#cxArchive').textContent = o.archive ? 'Terugzetten' : 'Archiveren';
    $('#cxFolder').parentElement.hidden = !rootJob(r)?.standalone;
    const folder = $('#cxFolder');
    if (document.activeElement !== folder) {
      folder.replaceChildren(new Option('Geen project', ''));
      for (const row of jobs)
        if (!row.rootId && !row.standalone && row.project)
          folder.add(new Option(projectName(row.id), row.id));
      folder.value = o.collection || '';
    }
    resize();
    requestAnimationFrame(scroll);
  }
  $('#queueMsg').insertAdjacentHTML('beforebegin', btn('Status', 'Voortgang'));
  function showStatus(text) {
    if (
      /^(?:ga verder|hervat|ga door)[.! ]*$/i.test(text.trim()) &&
      ['Gepauzeerd', 'Fout'].includes(job()?.state) &&
      !staged(focused).length &&
      !job().legacy
    ) {
      const current = id;
      action({ op: 'resume', id: current }).then(() => {
        if (current === id && job().state === 'Bezig' && field.value.trim() === text.trim()) {
          field.value = '';
          chatDraft.removeItem(draftKey(focused));
          resize();
        }
      });
      return true;
    }
    const t = job();
    if (
      !t ||
      !['Bezig', 'Gepauzeerd'].includes(t.state) ||
      !/^(?:hoe\s*ver(?: (?:ben je|is (?:die|hij)|zijn we))?|status|voortgang)[?!. ]*$/i.test(
        text.trim(),
      )
    )
      return false;
    const p = t.updateProgress;
    $('#chatNotice').textContent =
      t.state +
      ' · ' +
      (p
        ? p.checked +
          ' van ' +
          p.items +
          ' deeleisen getest · ' +
          (p.items - p.checked) +
          ' open · '
        : '') +
      (t.council?.phase || 'Bekijk de activiteit voor details.');
    if (field.value.trim() === text.trim()) {
      field.value = '';
      chatDraft.removeItem(draftKey(focused));
      resize();
    }
    return true;
  }
  $('#cxStatus').onclick = () => showStatus('Voortgang');
  window.chat2 = {
    toggleLayout,
    showStatus,
    statusButton(t) {
      $('#cxStatus').hidden = !['Bezig', 'Gepauzeerd'].includes(t.state);
    },
    list,
    activity,
    answer,
    actions,
    paint,
    decorate,
    slice: (turns, r) => turns.slice(-(caps.get(r) || 36)),
    position: (r) => positions.get(r),
    switchTo(prev, r) {
      if (prev) positions.set(prev, d.scrollTop);
      $('#cxClose').click();
      $('#cxMenu').hidden = true;
    },
  };
  if (chatReady) {
    messagesKey = '';
    chatRender();
  }
})();
