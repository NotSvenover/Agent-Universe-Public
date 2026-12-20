// Run from a clean Git worktree. Build tools and artifacts stay outside the source tree.
const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const tools = path.resolve(process.argv[2] || root);
const { build, Platform } = require(path.join(tools, 'node_modules/electron-builder'));
const dist = path.join(tools, 'node_modules/electron/dist');
const stage = fs.mkdtempSync(path.join(tools, 'stage-'));
const metadata = require(path.join(root, 'package.json'));
delete metadata.devDependencies;
delete metadata.dependencies;
metadata.author = 'Agent Universe';
metadata.description = 'Agent Universe voor Windows – testversie';
fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify(metadata));
const list = cp
  .execFileSync(
    'git',
    [
      'ls-files',
      '-z',
      '--',
      'src',
      'ui',
      'providers',
      'tests',
      'universe.cjs',
      'connectors.cjs',
      'VERSIES.md',
      'README.md',
      'docs',
    ],
    { cwd: root, encoding: 'utf8' },
  )
  .split('\0')
  .filter(Boolean);
for (const file of list) {
  const dest = path.join(stage, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(root, file), dest);
}
build({
  projectDir: stage,
  targets: Platform.WINDOWS.createTarget(['nsis']),
  config: {
    appId: 'nl.agentuniverse.preview',
    productName: metadata.productName,
    electronVersion: require(path.join(tools, 'node_modules/electron/package.json')).version,
    electronDist: dist,
    asar: false,
    npmRebuild: false,
    directories: { output: path.join(tools, 'out-' + path.basename(stage)) },
    win: { signAndEditExecutable: false, artifactName: 'Agent-Universe-Preview-Setup.exe' },
    nsis: {
      oneClick: false,
      perMachine: false,
      allowElevation: false,
      allowToChangeInstallationDirectory: true,
      runAfterFinish: false,
      createDesktopShortcut: true,
    },
    publish: null,
  },
})
  .then((files) => console.log(files))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
