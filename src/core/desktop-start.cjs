// Launch from the user's existing project root. Never move a Projecten tree.
const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process');
const root = require('./root.cjs');
const version = require('../../package.json').dependencies.electron;
const runtime = path.join(process.env.LOCALAPPDATA, 'AgentUniverseDesktop', 'runtime-' + version);
const executable = (folder) =>
  path.join(folder, 'node_modules', 'electron', 'dist', 'electron.exe');
function prepare() {
  const bundled = path.join(root, 'runtime', 'electron', 'electron.exe');
  if (fs.existsSync(bundled)) return bundled;
  const exe = executable(runtime);
  if (fs.existsSync(exe)) return exe;
  if (require.main === module)
    console.log('De desktopsoftware wordt eenmalig geïnstalleerd. Dit kan enkele minuten duren.');
  fs.mkdirSync(path.dirname(runtime), { recursive: true });
  const stage = fs.mkdtempSync(runtime + '-');
  for (const name of ['package.json', 'package-lock.json'])
    fs.copyFileSync(path.join(root, name), path.join(stage, name));
  const opts = { cwd: stage, windowsHide: true, stdio: 'pipe', timeout: 240000 };
  cp.execFileSync(
    'cmd.exe',
    ['/d', '/c', 'npm.cmd ci --omit=dev --ignore-scripts --no-audit --no-fund'],
    opts,
  );
  cp.execFileSync(process.execPath, ['node_modules/electron/install.js'], opts);
  if (!fs.existsSync(executable(stage))) throw Error('Desktopsoftware ontbreekt');
  fs.renameSync(stage, runtime);
  return exe;
}
function launch(waitFor = 0) {
  const app = cp.spawn(prepare(), [root, '--installed-profile', '--wait-for=' + waitFor], {
    env: { ...process.env, UNIVERSE_NODE: process.execPath },
    cwd: root,
    windowsHide: false,
    detached: true,
    stdio: 'ignore',
  });
  app.unref();
  return app;
}
if (require.main === module) {
  try {
    if (process.argv.includes('--prepare')) prepare();
    else if (process.argv.includes('--chat-preview')) {
      const preview = cp.spawn(prepare(), [root, '--chat-preview'], {
        cwd: root,
        windowsHide: false,
        detached: true,
        stdio: 'ignore',
      });
      preview.unref();
    } else launch();
  } catch {
    console.error(
      'De desktopsoftware kon niet starten. Controleer internet, Node.js en npm. Je gegevens blijven bewaard.',
    );
    process.exitCode = 1;
  }
}
module.exports = { prepare, launch };
