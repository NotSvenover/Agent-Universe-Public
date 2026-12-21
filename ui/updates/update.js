(() => {
  const rail = document.querySelector('#atlasRail');
  if (!rail || document.body.classList.contains('roundViewer')) return;
  const button = document.createElement('button');
  button.id = 'programButton';
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.title = 'Programma-updates';
  button.setAttribute('aria-label', button.title);
  button.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10a8 8 0 0 1 13.5-4L20 9M20 3v6h-6M20 14a8 8 0 0 1-13.5 4L4 15M4 21v-6h6"/></svg><span>Updates</span>';
  rail.insertBefore(button, rail.querySelector('.amMeter'));
  const q = (id) => document.getElementById('program' + id);
  const dialog = q('Dialog'),
    apply = q('Apply'),
    check = q('Check'),
    close = q('Close');
  let state = {},
    serial = 0,
    applying = false,
    timer,
    checking = false;
  const defer = q('Defer');
  let queued = '';
  defer.onclick = () => {
    queued = queued ? '' : state.target;
    render();
    schedule();
  };
  function clientBlock() {
    if (sending || sendingRoots.size || preparing.size) return 'Wacht tot je bericht is verstuurd.';
    if ([...pendingMedia.values()].some((list) => list.length))
      return 'Verstuur of verwijder eerst de bijlage in je chat.';
    if (document.querySelector('#message')?.value.trim())
      return 'Verstuur of bewaar eerst het bericht dat je aan het typen bent.';
    if (
      ['#amContent textarea', '#learnTopics'].some((selector) => {
        const field = document.querySelector(selector);
        return field?.value?.trim() && field.getClientRects().length;
      })
    )
      return 'Rond eerst de invoer in je open paneel af.';
    if (document.querySelector('dialog[open]:not(#programDialog)'))
      return 'Rond eerst het andere venster af.';
    return '';
  }
  function render() {
    const reason = state.blocked || clientBlock();
    const local = state.target?.startsWith('local-');
    const restart = state.pending && local;
    button.dataset.pending = String(!!state.pending);
    button.querySelector('span').textContent = state.pending
      ? reason
        ? 'Update wacht'
        : 'Bijwerken'
      : 'Updates';
    button.title = queued
      ? 'Update gepland · bekijk of annuleer'
      : state.pending
        ? reason
          ? 'Bijwerken zodra het kan'
          : 'Update downloaden en openen'
        : 'Programma-updates';
    button.setAttribute('aria-label', button.title);
    q('Version').textContent = state.appVersion ? 'Geïnstalleerd · ' + state.appVersion : '';
    q('Status').textContent =
      state.message ||
      (checking
        ? 'Controleren op updates…'
        : state.pending
          ? state.version + (local ? ' staat klaar op je pc.' : ' staat klaar op GitHub.')
          : state.at
            ? 'Je hebt de nieuwste versie.'
            : 'Klik op Controleren om de nieuwste versie op te halen.');
    q('Reason').textContent = reason;
    q('Help').textContent =
      state.zip && state.pending
        ? 'Universe maakt een reservekopie van de gewijzigde programmabestanden. Je gesprekken en kennis blijven bewaard.'
        : 'Je gesprekken en kennis blijven bewaard. Universe opent de nieuwe versie zodra de update klaar is.';
    apply.textContent = state.target?.startsWith('local-code-')
      ? 'Lokale wijzigingen laden'
      : restart
        ? 'Nieuwe versie laden'
        : 'Bijwerken en herstarten';
    apply.hidden = !state.pending;
    apply.disabled = !!reason || checking;
    check.disabled = checking;
    if (!state.pending || state.target !== queued) queued = '';
    defer.hidden = !state.pending || (!queued && !state.blocked);
    defer.disabled = checking || applying;
    defer.textContent = queued ? 'Geplande update annuleren' : 'Bijwerken zodra het kan';
    if (queued)
      q('Help').textContent =
        'Houd dit venster open. De update wacht op je taken en leerrondes. Je kunt de planning hier annuleren.';
  }
  async function request(key, id) {
    const res = await fetch(url + '/action', {
      method: 'POST',
      body: JSON.stringify({ op: 'programUpdate', key, id }),
    });
    const data = await res.json();
    if (!res.ok) throw Error(typeof data === 'string' ? data : 'Universe is nog bezig.');
    return data;
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(
      () => {
        if (document.hidden && !queued) schedule();
        else
          probe(
            state.pending && state.kind === 'github' && Date.now() - state.at > 60000
              ? 'check'
              : dialog.open || state.pending
                ? 'status'
                : 'auto',
          );
      },
      dialog.open ? 3000 : state.pending ? 10000 : 60000,
    );
  }
  async function probe(key) {
    if (applying || checking) return;
    if (!routeSettings?.appVersion) {
      if (dialog.open) {
        state = {
          message:
            'Start Universe één keer opnieuw via Start Universe.cmd om deze knop te activeren.',
        };
        render();
      }
      schedule();
      return;
    }
    const seq = ++serial;
    checking = key === 'check';
    if (checking) render();
    try {
      const next = await request(key);
      if (seq === serial) state = next;
    } catch (e) {
      if (seq === serial) state = { message: e.message };
    } finally {
      if (seq === serial) {
        checking = false;
        render();
        if (
          queued &&
          queued === state.target &&
          state.pending &&
          !state.blocked &&
          !clientBlock()
        ) {
          queued = '';
          await apply.onclick();
        } else schedule();
      }
    }
  }
  async function reconnect(old) {
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 500));
      try {
        const r = await fetch(url + '/state', {
          cache: 'no-store',
          signal: AbortSignal.timeout(1800),
        });
        if (!r.ok) continue;
        const data = await r.json();
        if (data.generation && data.generation !== old) {
          location.reload();
          return;
        }
      } catch {}
    }
    throw Error('De nieuwe versie reageert nog niet. Controleer of Universe nog draait.');
  }
  apply.onclick = async () => {
    if (!state.pending || applying || checking || clientBlock() || state.blocked) {
      render();
      return;
    }
    ++serial;
    clearTimeout(timer);
    applying = true;
    close.disabled = check.disabled = apply.disabled = true;
    const launch = document.getElementById('uvLaunchTemplate')?.content?.cloneNode(true);
    const overlay = launch?.querySelector('#uvLaunch');
    if (overlay) {
      overlay.querySelector('[data-status]').textContent = state.target.startsWith('local-')
        ? 'De nieuwe versie laden…'
        : 'De update downloaden en controleren…';
      overlay.querySelector('[data-note]').textContent =
        'Houd Universe open tot de update klaar is.';
      if (!dialog.open) dialog.showModal();
      dialog.append(launch);
    }
    q('Status').textContent = 'Bestanden controleren en Universe bijwerken…';
    try {
      const result = await request('apply', state.target);
      if (!result.restarting) throw Error('De update kon niet starten.');
      q('Status').textContent = 'Universe wordt opnieuw geopend…';
      await reconnect(result.generation);
    } catch (e) {
      overlay?.remove();
      applying = false;
      close.disabled = false;
      state = { message: e.message };
      render();
      schedule();
    }
  };
  button.onclick = async () => {
    if (applying || checking) return;
    if (!dialog.open) dialog.showModal();
    render();
    if (queued) return;
    await probe('check');
    if (!state.pending || !state.target || applying) return;
    if (state.blocked || clientBlock()) {
      queued = state.target;
      render();
      schedule();
      return;
    }
    return apply.onclick();
  };
  check.onclick = () => probe('check');
  close.onclick = () => dialog.close();
  dialog.oncancel = (e) => {
    if (applying) e.preventDefault();
  };
  dialog.onclose = schedule;
  window.addEventListener(
    'universe:state',
    () => {
      if (!timer && !applying) probe('auto');
    },
    { once: true },
  );
  let lastEdit;
  window.addEventListener('universe:state', () => {
    const id = jobs.find(
      (j) => j.selfEdit && j.state === 'Klaar' && j.council?.changed?.length,
    )?.id;
    if (id && id !== lastEdit && !applying && !checking) {
      lastEdit = id;
      probe('status');
    }
  });
  if (routeSettings?.appVersion) probe('auto');
})();
