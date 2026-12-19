// User-initiated entry point for a round that may still belong to an older window.
const fs = require('node:fs'),
  path = require('node:path');
const read = (dir, file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
async function owner(dir, request = fetch, expected, primary = false) {
  let profile = dir,
    id;
  if (!primary && fs.existsSync(path.join(dir, 'learning-transfer.json'))) {
    const marker = read(dir, 'learning-transfer.json');
    if (typeof marker.name !== 'string' || !/^learning-[a-z0-9-]{1,70}$/.test(marker.name))
      throw Error();
    const other = path.join(dir, marker.name);
    if (!fs.lstatSync(other).isDirectory()) throw Error();
    const round = require('./learning-session.cjs').create(other, Date.now).read();
    if (!round || round.id !== marker.id) throw Error();
    if (round.reason === 'active') {
      profile = other;
      id = round.id;
    }
  }
  if (expected && (!id || expected !== id)) throw Error();
  const { url, pid } = read(profile, 'universe-instance.json');
  if (
    !Number.isSafeInteger(pid) ||
    pid <= 0 ||
    typeof url !== 'string' ||
    !/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}\/[0-9a-f-]{36}$/.test(url)
  )
    throw Error();
  process.kill(pid, 0); // Read-only existence test.
  const response = await request(url + '/action', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(3500),
    headers: { Origin: new URL(url).origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ op: 'learning', key: 'status' }),
  });
  if (!response.ok) throw Error();
  const info = await response.json();
  if (!info?.phase || (id && info.id !== id)) throw Error();
  return { address: url + (id ? '#live-verbeteren' : '#verbeteren'), info };
}
async function address(dir, request) {
  // Only fall back to the separate window if the main app cannot yet see this round.
  if (fs.existsSync(path.join(dir, 'learning-transfer.json'))) {
    try {
      const initial = read(dir, 'learning-transfer.json');
      const main = await owner(dir, request, undefined, true);
      if (main.info.id === initial.id && (main.info.external || !main.info.running))
        return main.address;
    } catch {}
  }
  return (await owner(dir, request)).address;
}
async function describe(dir, state, request) {
  if (!state.external || !state.running) return state;
  try {
    const { info } = await owner(dir, request, state.id);
    if (!info.running || !info.withoutCodex || info.start !== state.start || info.end !== state.end)
      return state;
    const list = (a) =>
      Array.isArray(a) ? a.filter((s) => typeof s === 'string').slice(0, 12) : [];
    // Never send the other window's private address, controls or authorization to this tab.
    return {
      ...state,
      phase: String(info.phase).slice(0, 150),
      active: list(info.active),
      current: list(info.current),
      events: list(info.events),
    };
  } catch {
    return state;
  }
}
if (require.main === module) {
  address(path.join(process.env.LOCALAPPDATA, 'AgentUniverse'))
    .then((url) => {
      require('node:child_process')
        .spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' })
        .unref();
    })
    .catch(() => {
      console.error('Geen bereikbaar leervenster. Open Start Universe.cmd en klik op Verbeteren.');
      process.exitCode = 1;
    });
}
module.exports = { address, describe };
