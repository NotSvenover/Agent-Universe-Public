const APP_ROOT = require('./root.cjs');
const fs = require('fs'),
  p = require('path'),
  cp = require('child_process');
function find(refresh = false) {
  let exe = !refresh && process.env.CODEX_APP_RUNTIME_CLI_PATH;
  if (!exe || !fs.existsSync(exe)) {
    const loc = cp
      .spawnSync(
        p.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          '(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation',
        ],
        { windowsHide: true, encoding: 'utf8', timeout: 8000 },
      )
      .stdout?.trim();
    if (!loc) return null;
    exe = p.join(loc, 'app/resources/codex.exe');
  }
  if (!fs.existsSync(exe)) return null;
  return exe;
}
let exe = find(),
  checked = Date.now();
function locate(refresh = false) {
  if (refresh || ((!exe || !fs.existsSync(exe)) && Date.now() - checked > 30000)) {
    exe = find(refresh);
    checked = Date.now();
  }
  return exe;
}
const extra = exe ? ['gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.3-astra'] : [];
// On Windows the npm launcher starts a second process without windowsHide.
function nativeCodex(js, arch = process.arch) {
  const target = { x64: 'x86_64', arm64: 'aarch64' }[arch];
  if (!target) return null;
  const root = p.resolve(p.dirname(js), '..');
  const pkg = 'codex-win32-' + arch;
  for (const dir of [p.join(root, 'node_modules/@openai', pkg), p.join(root, '..', pkg), root]) {
    for (const sub of ['bin', 'codex']) {
      const file = p.join(dir, 'vendor', target + '-pc-windows-msvc', sub, 'codex.exe');
      if (fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return file;
    }
  }
  return null;
}
function runtime(preferDesktop = false, base = APP_ROOT) {
  const cli = locate();
  if (preferDesktop && cli) return { file: cli, args: [] };
  const candidates = [
    process.env.APPDATA &&
      p.join(process.env.APPDATA, 'npm/node_modules/@openai/codex/bin/codex.js'),
    p.join(base, 'providers/codex/node_modules/@openai/codex/bin/codex.js'),
  ];
  const js = candidates.find((v) => v && fs.existsSync(v));
  if (js && process.platform === 'win32') {
    const file = nativeCodex(js) || cli;
    if (file) return { file, args: [] };
  }
  if (js) return { file: process.execPath, args: [js] };
  return cli ? { file: cli, args: [] } : null;
}
module.exports = {
  get exe() {
    return locate();
  },
  locate,
  extra,
  runtime,
  nativeCodex,
};
