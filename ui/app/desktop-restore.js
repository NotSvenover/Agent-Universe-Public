// Restore before the normal page scripts read user preferences.
(() => {
  const saved = window.universeSaved;
  const launch = document.getElementById('uvLaunchTemplate')?.content.cloneNode(true);
  if (launch) document.body.append(launch);
  const overlay = document.getElementById('uvLaunch');
  if (overlay)
    overlay.querySelector('[data-status]').textContent = 'Voorkeuren en concepten herstellen…';
  delete window.universeSaved;
  const restore = (store, entries) => {
    for (const [key, value] of entries) {
      if (store.getItem(key) !== null && store.getItem(key) !== value)
        throw Error('Bestaande voorkeur of concept bewaard. Controleer de overdracht.');
      store.setItem(key, value);
      if (store.getItem(key) !== value)
        throw Error('De browsergegevens konden niet worden bevestigd.');
    }
  };
  try {
    restore(localStorage, saved.local);
    restore(sessionStorage, saved.session);
  } catch (e) {
    overlay?.remove();
    alert(e.message);
    return;
  }
  addEventListener(
    'DOMContentLoaded',
    async () => {
      try {
        const files = new Map();
        for (const f of saved.files) {
          const r = await fetch(location.pathname + '/transfer/' + f.id);
          if (!r.ok) throw Error();
          const blob = await r.blob();
          if (blob.size !== f.size) throw Error();
          if (!files.has(f.owner)) files.set(f.owner, []);
          files
            .get(f.owner)
            .push(new File([blob], f.name, { type: f.type, lastModified: f.lastModified }));
        }
        for (const [owner, list] of files) pendingMedia.set(owner, list);
        if (files.size) mediaRow();
        const ack = await fetch(location.pathname + '/received/' + saved.id, { method: 'POST' });
        if (!ack.ok) throw Error();
      } catch {
        alert('De overdracht is nog niet bevestigd. De lokale kopie blijft bewaard.');
      } finally {
        overlay?.remove();
      }
    },
    { once: true },
  );
})();
