// Runs in the original tab only during a browser-to-desktop handover.
(async () => {
  const notice = document.createElement('dialog');
  const template = document.getElementById?.('uvLaunchTemplate');
  if (template) notice.append(template.content.cloneNode(true));
  const progress = (message, done = false) => {
    const view = notice.querySelector?.('#uvLaunch');
    if (!view) {
      notice.textContent = message;
      return;
    }
    view.querySelector('[data-stage]').textContent = 'Overstap naar de app';
    view.querySelector('[data-status]').textContent = message;
    view.querySelector('[data-note]').textContent = done
      ? 'Controleer je gegevens in het nieuwe venster.'
      : 'Laat dit tabblad open. Je gegevens blijven op deze pc.';
    if (done) view.dataset.done = 'true';
  };
  progress('Concepten en voorkeuren verzamelen…');
  document.body.append(notice);
  notice.showModal();
  async function post(name, body) {
    const res = await fetch(location.pathname + '/' + name, { method: 'POST', body });
    const result = await res.json();
    if (!res.ok) throw Error(result);
    return result;
  }
  try {
    const take = (store, pattern) =>
      Object.keys(store)
        .filter((k) => pattern.test(k))
        .map((k) => [k, store.getItem(k)]);
    const payload = {
      id: crypto.randomUUID(),
      local: take(
        localStorage,
        /^universe(?:-view|-scene|\.chatDock|\.panel\.[\w-]+|\.atlas\.preferences)$/,
      ),
      session: take(
        sessionStorage,
        /^universe(?:-draft-[\w-]+|\.intake\.[\w-]+|\.learning\.open)$/,
      ),
      files: [],
    };
    if (preparing.size) throw Error('Er wordt nog een bestand verwerkt.');
    for (const [owner, list] of pendingMedia) {
      for (const f of list) {
        progress('Bijlage ' + (payload.files.length + 1) + ' overzetten…');
        const id = await post('transfer-file', f);
        payload.files.push({
          owner,
          id,
          name: f.name,
          type: f.type,
          size: f.size,
          lastModified: f.lastModified,
        });
      }
    }
    progress('Desktopsoftware controleren en zo nodig downloaden…');
    await post('transfer', JSON.stringify(payload));
    progress('De desktopapp wordt geopend.', true);
  } catch (e) {
    notice.textContent = 'Overstap gepauzeerd. ' + e.message;
    const button = document.createElement('button');
    button.textContent = 'Terug naar Universe';
    button.onclick = () => notice.close();
    notice.append(button);
  }
})();
