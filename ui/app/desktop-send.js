// Runs in the original tab only during a browser-to-desktop handover.
(async () => {
  const notice = document.createElement('dialog');
  notice.textContent =
    'Universe zet je gegevens lokaal over naar de desktopapp. Houd dit tabblad open.';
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
    await post('transfer', JSON.stringify(payload));
    notice.textContent =
      'De desktopapp wordt geopend. Laat dit tabblad staan tot je de gegevens in de app ziet.';
  } catch (e) {
    notice.textContent = 'Overstap gepauzeerd. ' + e.message;
    const button = document.createElement('button');
    button.textContent = 'Terug naar Universe';
    button.onclick = () => notice.close();
    notice.append(button);
  }
})();
