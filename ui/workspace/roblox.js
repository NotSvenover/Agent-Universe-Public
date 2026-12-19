(() => {
  const el = (id) => document.getElementById(id);
  const win = el('rbWindow');
  if (!win || !el('atlasRail') || location.hash === '#live-verbeteren') return;
  const icon =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 2 16 4-4 16L2 18z M10 9l5 1-1 5-5-1z"/></svg>';
  const rail = document.createElement('button');
  rail.id = 'rbOpen';
  rail.title = 'Roblox Studio';
  rail.setAttribute('aria-label', rail.title);
  rail.className = 'amNav';
  rail.innerHTML = icon + '<span>Roblox Studio</span>';
  el('atlasRail').querySelector('.growSpace').before(rail);
  const quick = document.createElement('button');
  quick.type = 'button';
  quick.id = 'rbQuick';
  quick.title = 'Roblox Studio verbinden met deze chat';
  quick.innerHTML = icon + 'Studio';
  el('deskBar').append(quick);
  el('chatNotice').before(el('rbActive'));
  let preview,
    opening = false,
    deciding = false,
    previous;
  const state = () => routeSettings.studioChat;
  const forRoot = (root) => (state()?.root === root ? state() : null);
  const post = async (key, root, items = {}, approved = false) => {
    const res = await fetch(url + '/action', {
      method: 'POST',
      body: JSON.stringify({ op: 'studioChat', key, id: root, items, approved }),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data);
    return data;
  };
  function message(text = '', error = false) {
    el('rbNotice').textContent = text;
    el('rbNotice').classList.toggle('uvWarn', error);
  }
  let savingMode = false;
  function showMode() {
    const direct = routeSettings.crew?.default?.studioAuto === true;
    const locked = savingMode || !!state()?.busy;
    el('rbDirect').checked = direct;
    el('rbCheckMode').hidden = !direct;
    el('rbChecks').checked = routeSettings.crew?.default?.studioChecks !== false;
    el('rbDirect').disabled = locked;
    el('rbChecks').disabled = locked || !direct;
  }
  function show() {
    const link = state();
    el('rbChatTitle').textContent = link
      ? projectName(link.root)
      : job()
        ? projectName(rootOf(job()))
        : 'Nieuwe chat';
    showMode();
    el('rbChoose').hidden = true;
    el('rbHow').open = false;
    el('rbConnect').textContent = 'Verbinden';
    el('rbConnect').hidden = !!link;
    el('rbClose').hidden = !link;
    el('rbGo').hidden = !link;
    el('rbIntro').hidden = !!link;
    el('rbClose').disabled = !!link?.busy;
    message(
      link ? (link.connected ? 'Verbonden met ' : 'Verbinding verloren met ') + link.label : '',
      !!link && !link.connected,
    );
    if (!win.open) win.showModal();
  }
  function go(root) {
    win.close();
    panel(true);
    tab = 'chat';
    const target = threadJobs(root)[0] || rootJob(root);
    if (target && rootOf(job()) !== root) choose(target.id);
    else render();
    el('message').focus();
  }
  async function connect() {
    if (opening) return;
    opening = true;
    el('rbConnect').disabled = true;
    el('rbExit').disabled = true;
    message('Studio zoeken…');
    try {
      if (!job()) await newStandalone();
      const root = rootOf(job());
      if (!root) throw Error('Open een chat en probeer opnieuw.');
      const reply = await post('connect', root, {
        target: el('rbChoose').hidden ? undefined : el('rbPlace').value,
      });
      if (reply.choices) {
        el('rbChoose').hidden = false;
        el('rbPlace').replaceChildren(
          ...reply.choices.map(
            (s, i) => new Option(i + 1 + ' · ' + s.name + (s.mode ? ' · ' + s.mode : ''), s.id),
          ),
        );
        message();
        el('rbPlace').focus();
        return;
      }
      routeSettings.studioChat = reply;
      go(root);
      await load();
    } catch (e) {
      message(e.message, true);
      el('rbChoose').hidden = true;
      el('rbHow').open = true;
      el('rbConnect').textContent = 'Opnieuw verbinden';
    } finally {
      opening = false;
      el('rbConnect').disabled = false;
      el('rbExit').disabled = false;
    }
  }
  function fail(e) {
    if (win.open) message(e.message, true);
    else el('rbError').textContent = e.message;
  }
  async function detach() {
    const link = state();
    if (!link) return;
    try {
      await post('close', link.root, { lease: link.lease });
      routeSettings.studioChat = null;
      win.close();
      render();
      await load();
    } catch (e) {
      fail(e);
    }
  }
  async function review(link) {
    const ticket = link.approval.ticket;
    preview = ticket;
    el('rbYes').disabled = true;
    el('rbAction').textContent = 'Toestemming nodig · ' + link.approval.tool;
    el('rbArgs').textContent = 'Voorstel ophalen…';
    try {
      const result = await post('preview', link.root, { ticket, lease: link.lease });
      if (preview !== ticket) return;
      const args = { ...result.arguments };
      delete args.studio_id;
      delete args.datamodel_type;
      el('rbArgs').textContent =
        result.tool === 'execute_luau' && Object.keys(args).length === 1
          ? args.code
          : JSON.stringify(args, null, 2);
      el('rbYes').disabled = false;
    } catch (e) {
      if (preview === ticket) el('rbArgs').textContent = e.message;
    }
  }
  async function decide(approved) {
    const link = forRoot(focused);
    if (!link?.approval || deciding || link.approval.ticket !== preview) return;
    deciding = true;
    el('rbYes').disabled = el('rbNo').disabled = true;
    try {
      await post('decision', link.root, { lease: link.lease, ticket: preview }, approved);
      await load();
    } catch (e) {
      fail(e);
      preview = undefined;
      await load().catch(() => {});
    } finally {
      deciding = false;
      el('rbNo').disabled = false;
    }
  }
  function paint(root) {
    const link = forRoot(root);
    rail.classList.toggle('rbBound', !!state()?.connected);
    quick.hidden = !!link;
    el('rbActive').hidden = !link;
    if (previous !== link?.lease) {
      previous = link?.lease;
      el('rbError').textContent = '';
      hint();
    }
    const ticket = link?.approval?.ticket;
    el('rbConsent').hidden = !ticket;
    if (ticket !== preview) {
      preview = undefined;
      el('rbArgs').textContent = '';
      if (ticket) review(link);
    }
    if (!link) return;
    el('rbActive').classList.toggle('rbLost', !link.connected);
    el('rbLabel').textContent = (link.connected ? 'Studio · ' : 'Verbinding weg · ') + link.label;
    el('rbLabel').title = el('rbLabel').textContent;
    el('rbMode').textContent = link.automatic ? 'Direct' : 'Voorbeeld';
    el('rbMode').title = link.automatic
      ? 'Direct uitvoeren staat aan. Open Studio-instellingen.'
      : 'Toon een voorbeeld voor code. Open Studio-instellingen.';
    el('rbMode').setAttribute('aria-label', el('rbMode').title);
    if (win.open && !savingMode) showMode();
    el('rbDetach').disabled = link.busy;
    el('rbDetach').title = link.busy ? 'Stop de opdracht om te ontkoppelen' : 'Studio ontkoppelen';
    el('chatIntent').hidden = el('deskOpen').hidden = el('queueMsg').hidden = true;
    el('sendChat').disabled ||= !link.connected || link.busy;
  }
  win.oncancel = (e) => {
    if (opening) e.preventDefault();
  };
  rail.onclick = quick.onclick = show;
  el('rbMode').onclick = show;
  el('rbDirect').onchange = el('rbChecks').onchange = async (e) => {
    const checks = e.target.id === 'rbChecks',
      wanted = e.target.checked;
    savingMode = true;
    el('rbDirect').disabled = el('rbChecks').disabled = true;
    el('rbConnect').disabled = true;
    try {
      const res = await fetch(url + '/action', {
        method: 'POST',
        body: JSON.stringify({
          op: 'strategy',
          id: 'default',
          items: checks ? { studioChecks: wanted } : { studioAuto: wanted },
        }),
      });
      const result = await res.json();
      if (!res.ok) throw Error(result);
      (routeSettings.crew ??= {}).default = result;
      message(
        checks
          ? wanted
            ? 'Automatische Play-tests staan aan.'
            : 'Automatische Play-tests staan uit.'
          : wanted
            ? 'Direct uitvoeren staat aan op deze pc.'
            : 'Voor code krijg je weer een voorbeeld.',
      );
      await load();
    } catch (e) {
      message(e.message, true);
    } finally {
      savingMode = false;
      showMode();
      el('rbConnect').disabled = opening;
    }
  };
  el('rbExit').onclick = () => win.close();
  el('rbGo').onclick = () => {
    if (state()) go(state().root);
    else show();
  };
  el('rbConnect').onclick = connect;
  el('rbClose').onclick = el('rbDetach').onclick = detach;
  el('rbYes').onclick = () => decide(true);
  el('rbNo').onclick = () => decide(false);
  window.studioChat = { forRoot, paint };
})();
