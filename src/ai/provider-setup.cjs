const APP_ROOT = require('../core/root.cjs');
// Local, fixed actions only. No shell, arbitrary arguments, browser URLs or
// subprocess output can be supplied by a chat, a provider or the web interface.
const fs = require('node:fs'),
  path = require('node:path');
const { spawn } = require('node:child_process');
const desktop = require('../core/desktop.cjs');
const exists = (file) => {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};
function npmPath() {
  return [
    path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'),
    process.env.APPDATA && path.join(process.env.APPDATA, 'npm/node_modules/npm/bin/npm-cli.js'),
  ].find((p) => p && exists(p));
}
function run(file, args, cwd, timeout) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) =>
        !/^(?:CODEX_|npm_config_|NODE_OPTIONS$|GH_TOKEN|GITHUB_TOKEN|COPILOT_GITHUB_TOKEN|OPENAI_API_KEY)/i.test(
          k,
        ),
    ),
  );
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, {
      cwd,
      env,
      timeout,
      windowsHide: true,
      stdio: 'ignore',
      shell: false,
    });
    child.once('error', reject);
    child.once('close', (code) => (code === 0 ? resolve() : reject(Error('Afgebroken'))));
  });
}
async function install(target, npm, execute, required) {
  if (!npm) throw Error('Installeer Node.js 24 LTS met npm en open Universe opnieuw.');
  const parent = fs.realpathSync(target);
  const nodeModules = path.join(parent, 'node_modules');
  if (fs.lstatSync(nodeModules, { throwIfNoEntry: false }))
    throw Error(
      'De onderdelenmap bestaat al. Je installatie is behouden. Controleer de bestanden bij Bijwerken.',
    );
  const config = JSON.parse(fs.readFileSync(path.join(parent, 'package-lock.json'), 'utf8'));
  if (
    config.lockfileVersion !== 3 ||
    !config.packages ||
    Object.entries(config.packages).some(
      ([p, v]) =>
        p &&
        (!p.startsWith('node_modules/') ||
          p.includes('..') ||
          !/^https:\/\/registry\.npmjs\.org\//.test(v.resolved) ||
          !/^sha512-/.test(v.integrity)),
    )
  )
    throw Error('Controleer de meegeleverde pakketlijst.');
  const staging = fs.mkdtempSync(path.join(parent, '.universe-install-'));
  try {
    for (const name of ['package.json', 'package-lock.json'])
      fs.copyFileSync(path.join(parent, name), path.join(staging, name));
    await execute(
      process.execPath,
      [
        npm,
        'ci',
        '--include=optional',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        '--prefer-offline',
        '--registry=https://registry.npmjs.org/',
      ],
      staging,
      12 * 60000,
    );
    const built = path.join(staging, 'node_modules');
    if (!required.every((f) => exists(path.join(built, f))))
      throw Error('De installatie is onvolledig voor dit apparaat.');
    if (fs.lstatSync(nodeModules, { throwIfNoEntry: false }))
      throw Error('De onderdelenmap is intussen gewijzigd.');
    fs.renameSync(built, nodeModules);
  } finally {
    // We remove only our private staging directory. Never replace existing providers.
    if (
      path.dirname(staging) === parent &&
      path.basename(staging).startsWith('.universe-install-') &&
      fs.realpathSync(staging) === staging
    )
      fs.rmSync(staging, { recursive: true, force: true, maxRetries: 3 });
  }
}
function create({
  base = APP_ROOT,
  execute = run,
  runtime = () => desktop.runtime(false, base),
  npm = npmPath(),
  invalidate = () => {},
} = {}) {
  const providers = path.join(base, 'providers');
  const cpu = process.arch === 'arm64' ? 'arm64' : 'x64';
  const pilot = [
    '@github/copilot-win32-' + cpu + '/copilot.exe',
    '@microsoft/copilot-sdk/package.json',
  ];
  const codex = ['@openai/codex/bin/codex.js', '@openai/codex-win32-' + cpu + '/package.json'];
  const ready = (list) => list.every((f) => exists(path.join(providers, 'node_modules', f)));
  const state = { busy: false, action: '', ok: null, message: '' };
  function status() {
    return {
      ...state,
      codex: !!runtime(),
      pilot: ready(pilot),
      extras: ready(['node-llama-cpp/package.json', 'fflate/package.json']),
      npm: !!npm,
    };
  }
  function start(key) {
    if (key === 'status') return status();
    if (state.busy) throw Error('Rond eerst de lopende stap af.');
    const cli = runtime(),
      now = status();
    let perform, message, success, fail;
    if (key === 'login-codex' || key === 'login-pilot') {
      const cx = key === 'login-codex',
        name = cx ? 'ChatGPT' : 'GitHub';
      if (cx ? !cli : !now.pilot) throw Error('Installeer eerst de benodigde onderdelen.');
      const file = cx ? cli.file : path.join(providers, 'node_modules', pilot[0]);
      const args = cx
        ? [...cli.args, 'login']
        : ['login', '--web-flow', '--host', 'https://github.com'];
      perform = () => execute(file, args, base, 5 * 60000);
      message =
        'Rond je aanmelding bij ' + name + ' af in de browser. Dit venster mag open blijven.';
      success = 'Aanmelding bij ' + name + ' voltooid. Universe controleert nu de verbinding.';
      fail =
        'Aanmelden bij ' +
        name +
        ' is niet afgerond. Controleer je standaardbrowser en probeer opnieuw.';
    } else if (key === 'install-codex' || key === 'install-extras') {
      const cx = key === 'install-codex';
      if (cx ? now.codex : now.pilot && now.extras)
        throw Error('Deze onderdelen staan al op je pc.');
      perform = () =>
        install(
          cx ? path.join(providers, 'codex') : providers,
          npm,
          execute,
          cx ? codex : [...pilot, 'node-llama-cpp/package.json', 'fflate/package.json'],
        );
      message = 'Onderdelen ophalen en controleren… Houd Universe open.';
      success = cx
        ? 'Codex is geïnstalleerd. Kies Aanmelden.'
        : 'De extra onderdelen staan klaar. Je kunt je nu aanmelden.';
      fail =
        'Installatie niet voltooid. Controleer je internetverbinding en of je mag schrijven in de uitgepakte map.';
    } else throw Error('Onbekende koppelactie.');
    Object.assign(state, { busy: true, action: key, ok: null, message });
    Promise.resolve()
      .then(perform)
      .then(() => {
        Object.assign(state, { ok: true, message: success });
        invalidate(key);
      })
      .catch((e) => {
        const known =
          /^(?:Installeer Node\.js|De onderdelenmap|Controleer de meegeleverde|De installatie is onvolledig)/;
        Object.assign(state, { ok: false, message: known.test(e.message) ? e.message : fail });
      })
      .finally(() => {
        state.busy = false;
      });
    return status();
  }
  return { start, status };
}
module.exports = { create, install };
