const { app, protocol, BrowserWindow, session, shell, dialog } = require('electron');
const { fork } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const scheme = 'universe',
  home = 'universe://app/desktop';
const smoke = process.argv.includes('--smoke-test');
const rehearsal = smoke && process.argv.includes('--check-profile') && !app.isPackaged;
const live = !smoke && !app.isPackaged && process.argv.includes('--installed-profile');
const profile = smoke
  ? fs.mkdtempSync(path.join(app.getPath('temp'), 'universe-smoke-'))
  : path.join(
      process.env.LOCALAPPDATA || app.getPath('appData'),
      live ? 'AgentUniverseDesktop' : process.argv.includes('--chat-preview') ? 'UniverseChat2Preview' : 'AgentUniversePreview',
    );
if (rehearsal)
  require('./desktop-transfer.cjs').rehearse(
    path.join(process.env.LOCALAPPDATA, 'AgentUniverse'),
    path.join(profile, 'data'),
  );
fs.mkdirSync(path.join(profile, 'window'), { recursive: true });
app.setPath('userData', path.join(profile, 'window'));
protocol.registerSchemesAsPrivileged([
  {
    scheme,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);
let worker,
  win,
  next = 0,
  closing = false;
const pending = new Map();
function request(input) {
  return new Promise((resolve, reject) => {
    if (!worker?.connected) return reject(Error('Universe is gestopt.'));
    const id = ++next;
    pending.set(id, { resolve, reject });
    worker.send({ ...input, id }, (err) => {
      if (err) {
        pending.delete(id);
        reject(err);
      }
    });
  });
}
let starting = false;
async function route(req) {
  if (starting && req.url === home && req.method === 'GET') {
    const view = fs.readFileSync(path.join(app.getAppPath(), 'ui/updates/launch.html'), 'utf8');
    const moving =
      live &&
      fs.existsSync(path.join(process.env.LOCALAPPDATA, 'AgentUniverse', 'desktop-browser.json'));
    return new Response(
      '<!doctype html><html lang="nl"><meta charset="utf-8"><title>Agent Universe</title><body>' +
        (moving
          ? view.replace('Je werkruimte openen…', 'Je gegevens controleren en de app openen…')
          : view) +
        '</body></html>',
      {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
        },
      },
    );
  }
  const u = new URL(req.url);
  if (
    u.protocol !== 'universe:' ||
    u.host !== 'app' ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    !['GET', 'POST'].includes(req.method)
  )
    return new Response(null, { status: 403 });
  // Chromium can omit Origin for a custom scheme. onBeforeRequest verifies the sending frame.
  if (
    req.method === 'POST' &&
    req.headers.has('origin') &&
    req.headers.get('origin') !== 'universe://app'
  )
    return new Response(null, { status: 403 });
  try {
    const reply = await request({
      method: req.method,
      path: u.pathname,
      headers: Object.fromEntries(req.headers),
      body: req.method === 'POST' ? Buffer.from(await req.arrayBuffer()).toString('base64') : null,
    });
    return new Response(
      [204, 304].includes(reply.status) ? null : Buffer.from(reply.body, 'base64'),
      {
        status: reply.status,
        headers: reply.headers,
      },
    );
  } catch {
    return new Response(null, { status: 503 });
  }
}
function start() {
  const root = app.getAppPath();
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
  const bundled = path.join(root, 'runtime', 'node', 'node.exe');
  const node = live && (fs.existsSync(bundled) ? bundled : process.env.UNIVERSE_NODE);
  if (node) {
    // Windows exposes Path and PATH as aliases until the environment is copied.
    const inherited = process.env.PATH || process.env.Path || '';
    if (process.platform === 'win32') {
      for (const key of Object.keys(env)) if (key.toUpperCase() === 'PATH') delete env[key];
    }
    env.PATH = [path.dirname(node), inherited].filter(Boolean).join(path.delimiter);
  }
  if (live) {
    delete env.UNIVERSE_DATA;
    if (node) delete env.ELECTRON_RUN_AS_NODE;
  } else Object.assign(env, { UNIVERSE_DATA: path.join(profile, 'data'), GEMINI_API_KEY: '' });
  if(!live && !smoke && process.argv.includes('--chat-preview')) env.UNIVERSE_CHAT_PREVIEW='1';
  worker = fork(
    path.join(root, 'universe.cjs'),
    [live ? '--desktop-live' : '--desktop-preview', ...(rehearsal ? ['--check-profile'] : [])],
    {
      execPath: node || process.execPath,
      cwd: root,
      windowsHide: true,
      serialization: 'json',
      silent: true,
      env,
    },
  );
  worker.stdout.resume();
  worker.stderr.on('data', (d) => {
    if (smoke) process.stderr.write(d);
  });
  worker.on('exit', () => {
    for (const r of pending.values()) r.reject(Error('Gestopt'));
    pending.clear();
    if (!closing) {
      if (!smoke)
        dialog.showErrorBox('Universe', 'De achtergrondtaak is gestopt. Open Universe opnieuw.');
      app.exit(1);
    }
  });
  worker.on('message', ({ ready, id, error, reply, relaunch, startup }) => {
    if (startup === 'team') {
      if (!smoke && !win.isDestroyed()) {
        win.webContents.executeJavaScript(
          "document.querySelector('#uvLaunch [data-status]')?.replaceChildren('Je AI-team en gesprekken voorbereiden…')"
        ).catch(() => {});
      }
      return;
    }
    if (relaunch && live) {
      closing = true;
      app.relaunch();
      app.quit();
      return;
    }
    if (ready) {
      if (closing || !win || win.isDestroyed()) return;
      win.loadURL(home);
      return;
    }
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    if (error) p.reject(Error('Geen antwoord'));
    else p.resolve(reply);
  });
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (closing || !win || win.isDestroyed()) return;
    win.show();
    win?.focus();
  });
  app.whenReady().then(async () => {
    if (live) {
      const waitFor = Number(process.argv.find((a) => a.startsWith('--wait-for='))?.split('=')[1]);
      const instance = path.join(
        process.env.LOCALAPPDATA,
        'AgentUniverse',
        'universe-instance.json',
      );
      for (let i = 0; i < 100 && waitFor && fs.existsSync(instance); i++)
        await new Promise((r) => setTimeout(r, 100));
      if (fs.existsSync(instance)) {
        try {
          const active = JSON.parse(fs.readFileSync(instance));
          if (!Number.isSafeInteger(active.pid) || active.pid < 1) throw Error();
          process.kill(active.pid, 0);
          dialog.showErrorBox(
            'Universe',
            'De browserversie draait nog. Rond eerst de overdracht daar af.',
          );
          app.exit(1);
          return;
        } catch (e) {
          if (e.code !== 'ESRCH') {
            dialog.showErrorBox(
              'Universe',
              'Controleer de actieve installatie. Je gegevens blijven intact.',
            );
            app.exit(1);
            return;
          }
        }
      }
    }
    session.defaultSession.webRequest.onBeforeRequest((d, done) => {
      const allowed =
        !closing && !!win && !win.isDestroyed() && !win.webContents.isDestroyed() &&
        d.webContentsId === win.webContents.id &&
        d.url.startsWith(home) &&
        (d.resourceType === 'mainFrame' ? d.url === home : d.frame?.url === home);

      done({ cancel: !allowed });
    });
    protocol.handle(scheme, route);
    session.defaultSession.setPermissionRequestHandler((wc, permission, done, details) =>
      done(
        !closing && !!win && !win.isDestroyed() && !wc?.isDestroyed() &&
        wc === win.webContents &&
          wc.getURL() === home &&
          permission === 'media' &&
          details.mediaTypes?.every((m) => m === 'audio') === true,
      ),
    );
    win = new BrowserWindow({
      width: 1440,
      height: 940,
      minWidth: 800,
      minHeight: 560,
      title: live ? 'Agent Universe' : process.argv.includes('--chat-preview') ? 'Universe Chat 2.0 Preview' : 'Agent Universe Preview',
      autoHideMenuBar: true,
      backgroundColor: '#05070a',
      show: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: false,
      },
    });
    if (!live && process.argv.includes('--chat-preview')) {
      win.on('page-title-updated', (event) => event.preventDefault());
    }
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\//.test(url) && !smoke) shell.openExternal(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
      if (url !== home) e.preventDefault();
    });
    win.once('ready-to-show', () => {
      if (!smoke && !closing && !win.isDestroyed()) win.show();
    });
    win.on('close', async (e) => {
      if (closing) return;
      e.preventDefault();
      const state = await request({ check: true }).catch(() => ({ busy: true }));
      if (closing || win.isDestroyed()) return;
      if (
        state.busy &&
        dialog.showMessageBoxSync(win, {
          message: 'Universe is nog bezig. Toch afsluiten?',
          buttons: ['Doorwerken', 'Afsluiten'],
          defaultId: 0,
          cancelId: 0,
        }) !== 1
      )
        return;
      closing = true;
      win.destroy();
      app.quit();
    });
    if (smoke)
      require('./desktop-smoke.cjs')(win, app, () => {
        closing = true;
        if (worker?.connected) worker.disconnect();
      });
    if (!smoke) {
      starting = true;
      await win.loadURL(home);
      starting = false;
    }
    start();
  });
  app.on('before-quit', () => {
    if (closing && worker?.connected) worker.disconnect();
  });
}
