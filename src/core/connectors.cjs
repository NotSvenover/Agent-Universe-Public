const APP_ROOT = require('./root.cjs');
const fs = require('fs'),
  p = require('path'),
  cp = require('child_process');
const urls = {
  vidiq: 'https://mcp.vidiq.com/mcp',
  tokscript: 'https://api.tokscript.com/mcp',
  descript: 'https://api.descript.com/v2/mcp',
  elevenlabs: 'https://api.elevenlabs.io/v1/mcp',
  canva: 'https://api.canva.com/connect/v1/mcp',
  buffer: 'https://mcp.buffer.com/mcp',
  kit: 'https://app.kit.com/mcp',
  chatfuel: 'https://mcp.chatfuel.com/panel',
};
function runtime() {
  const cli = require('./desktop.cjs').runtime();
  if (!cli) throw Error('Koppel Codex in AI-netwerk → Koppelingen.');
  return cli;
}
const browser = p.join(APP_ROOT, 'providers/node_modules/@playwright/mcp/cli.js');
const names = [...Object.keys(urls), 'universe_browser', 'cua_repl'];
async function canvaStatus() {
  const exe = require('./desktop.cjs').exe;
  if (!exe) return 'Codex Desktop ontbreekt';
  try {
    const result = await new Promise((ok, no) =>
      cp.execFile(
        exe,
        ['plugin', 'list', '--json'],
        { windowsHide: true, timeout: 14000, maxBuffer: 4194304 },
        (err, out) => (err ? no(err) : ok(out)),
      ),
    );
    const plugin = JSON.parse(result).installed.find(
      (x) => x.pluginId === 'canva@openai-curated-remote',
    );
    return plugin?.enabled ? 'Via Codex · /canva' : 'Activeer Canva in Codex';
  } catch {
    return 'Controleer Canva in Codex';
  }
}
async function list() {
  const cli = runtime();
  const data = await new Promise((ok, no) =>
    cp.execFile(
      cli.file,
      [...cli.args, 'mcp', 'list', '--json'],
      { windowsHide: true, timeout: 25000 },
      (err, out) => (err ? no(Error('Controleer de lokale Codex CLI.')) : ok(out)),
    ),
  );
  const rows = JSON.parse(data),
    canva = await canvaStatus();
  return names.map((name) => {
    if (name === 'canva') return { name, status: canva };
    const r = rows.find((x) => x.name === name);
    const mismatch = urls[name] && r && r.transport?.url !== urls[name];
    const status = mismatch
      ? 'Ander adres'
      : !r
        ? 'Ontbreekt'
        : !r.enabled
          ? 'Uit'
          : !urls[name]
            ? 'Ingesteld'
            : r.auth_status === 'not_logged_in'
              ? 'Aanmelden'
              : ['o_auth', 'oauth', 'bearer_token'].includes(r.auth_status)
                ? 'Aangemeld'
                : 'Controleer toegang';
    return { name, status };
  });
}
async function launch(key, root) {
  const cli = runtime();
  let args,
    cwd = APP_ROOT;
  if (key === 'session') {
    if (!root?.project) throw Error('Kies een project met bestanden.');
    require('../chat/chat.cjs').validate(root, process.env.UNIVERSE_DATA || APP_ROOT);
    cwd = root.project;
    args = ['-a', 'never', '-s', 'workspace-write'];
  } else {
    if (
      !Object.hasOwn(urls, key) ||
      (await list()).find((x) => x.name === key)?.status !== 'Aanmelden'
    )
      throw Error('Controleer de verbindingsstatus.');
    args = ['mcp', 'login', key];
  }
  await new Promise((ok, no) => {
    const cmd = `$ErrorActionPreference='Stop';Start-Process -WindowStyle Normal -FilePath $env:U_NODE -ArgumentList $env:U_ARGS -WorkingDirectory $env:U_ROOT`;
    const env = {
      ...process.env,
      U_NODE: cli.file,
      U_ARGS: [...cli.args.map((p) => '"' + p + '"'), ...args].join(' '),
      U_ROOT: cwd,
    };
    cp.execFile(
      p.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command', cmd],
      { env, windowsHide: true },
      (err) => (err ? no(Error('Starten mislukt.')) : ok()),
    );
  });
  return 'Gestart';
}
module.exports = { list, launch };
if (require.main === module) {
  const config = p.join(require('os').homedir(), '.codex/config.toml');
  if (!fs.existsSync(browser)) throw Error('Installeer eerst de extra onderdelen bij Koppelingen.');
  const old = fs.readFileSync(config, 'utf8');
  let add = '';
  for (const name of names.slice(0, -1)) {
    if (name === 'canva' || old.includes('[mcp_servers.' + name + ']')) continue;
    add +=
      '\n[mcp_servers.' +
      name +
      ']\n' +
      (urls[name]
        ? 'url = ' + JSON.stringify(urls[name])
        : 'command = "node"\nargs = ' +
          JSON.stringify([browser, '--browser', 'msedge', '--isolated'])) +
      '\n';
  }
  if (add) {
    fs.copyFileSync(config, config + '.backup-' + Date.now());
    fs.appendFileSync(config, add);
  }
  list().then(console.table);
}
