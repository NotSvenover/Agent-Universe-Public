// Build from a clean checkout, official extracted Node Windows distribution and Electron dist.
const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process');
const root = require('./root.cjs');
const [output, nodeRoot, electron, compiler] = process.argv.slice(2).map((p) => path.resolve(p));
const git = (...args) => cp.execFileSync('git', args, { cwd: root });
const branch = 'e2d590a9b009bff0ddbde35e3cc8201ee19488a2';
const legacy = 'Localhost - Niet actueel';
const payload = path.join(output, 'payload');
fs.mkdirSync(payload);
for (const [rev, folder] of [
  ['HEAD', '.'],
  [branch, legacy],
]) {
  const files = git('ls-tree', '-rz', '--name-only', rev, '--', folder)
    .toString()
    .split('\0')
    .filter(Boolean);
  for (const name of files) {
    const dest = path.join(payload, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, git('show', rev + ':' + name));
  }
}
if (!fs.existsSync(path.join(payload, legacy, 'Start browser.cmd')))
  throw Error('Missing browser archive');
if (
  !fs.existsSync(path.join(nodeRoot, 'LICENSE')) ||
  !fs.existsSync(path.join(electron, 'LICENSES.chromium.html'))
)
  throw Error('Missing runtime license');
if (
  fs.readFileSync(path.join(electron, 'version'), 'utf8').trim() !==
  require('../../package.json').dependencies.electron
)
  throw Error('Electron version mismatch');
const script = [
  'Unicode true',
  'Name "Agent Universe"',
  'OutFile "Agent-Universe-Setup.exe"',
  'InstallDir "$LOCALAPPDATA\\Programs\\Agent Universe"',
  'RequestExecutionLevel user',
  'SetCompressor /SOLID zlib',
  '!include "MUI2.nsh"',
  '!insertmacro MUI_PAGE_WELCOME',
  '!insertmacro MUI_PAGE_INSTFILES',
  '!insertmacro MUI_PAGE_FINISH',
  '!insertmacro MUI_LANGUAGE "Dutch"',
  'Section',
  'IfFileExists "$INSTDIR\\*.*" existing 0',
  'ReadEnvStr $0 LOCALAPPDATA',
  'IfFileExists "$0\\AgentUniverse\\missions*.json" existing 0',
  'IfFileExists "$0\\AgentUniverse\\universe-instance.json" existing 0',
  'IfFileExists "$0\\AgentUniverse\\learning.json" existing 0',
  'SetOutPath "$INSTDIR\\runtime\\node"',
  'File /r "' + nodeRoot + '\\*.*"',
  'SetOutPath "$INSTDIR\\runtime\\electron"',
  'File /r "' + electron + '\\*.*"',
  'SetOutPath "$INSTDIR"',
  'File /r "payload\\*.*"',
  'IfSilent done',
  ...['$DESKTOP', '$SMPROGRAMS'].map(
    (base) =>
      'CreateShortCut "' +
      base +
      '\\Agent Universe.lnk" "$INSTDIR\\runtime\\electron\\electron.exe" \'"$INSTDIR" --installed-profile\'',
  ),
  'Goto done',
  'existing:',
  'MessageBox MB_OK "Universe is al aanwezig. Kies Updates in je bestaande installatie om je gegevens te behouden." /SD IDOK',
  'SetErrorLevel 2',
  'Abort',
  'done:',
  'SectionEnd',
].join('\r\n');
fs.writeFileSync(path.join(output, 'setup.nsi'), script);
cp.execFileSync(compiler, ['/V2', 'setup.nsi'], {
  cwd: output,
  windowsHide: true,
  stdio: 'inherit',
});
