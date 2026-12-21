@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where node >nul 2>nul || (echo Installeer eerst Node.js 24 of hoger. & pause & exit /b 1)
(
node -e "require('node:vm').runInThisContext(require('fs').readFileSync('Bijwerken.cmd','utf8').replace(/^.*?\/\/ NODE\r?\n/s,''))" -- "%~1"
if errorlevel 1 (pause & exit /b 1)
if /i not "%~1"=="--check" pause
exit /b 0
)
// NODE
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const mode = process.argv[1] || '',
  app = mode === '--app-check' || /^--app-apply=[a-f0-9]{40}$/.test(mode);
const root = process.cwd(),
  exists = fs.existsSync,
  check = mode === '--check' || mode === '--app-check';
const cv = exists('server.js') && exists('start-clipverse.cmd'),
  un = exists('universe.cjs') && exists('Start Universe.cmd');
const repo = cv ? 'Clipverse' : 'Agent-Universe-Public',
  slug = 'NotSvenover/' + repo;
const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const hash = (b) =>
  crypto
    .createHash('sha1')
    .update('blob ' + b.length + '\0')
    .update(b)
    .digest('hex');
const read = (f) => (exists(f) ? fs.readFileSync(f) : null);
const same = (a, b) => a && b && a.equals(b);
async function download(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000), redirect: 'error' });
  if (!r.ok) throw Error('GitHub antwoordt met ' + r.status + '. Probeer later opnieuw.');
  return Buffer.from(await r.arrayBuffer());
}
async function ask() {
  if (app) return !check;
  const rl = require('node:readline/promises').createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    return (
      (await rl.question('Zijn taken klaar en is de app gestopt? Bijwerken [j/N] '))
        .trim()
        .toLowerCase() === 'j'
    );
  } finally {
    rl.close();
  }
}
function safe(f) {
  if (typeof f !== 'string') return false;
  const parts = f.split('/');
  const providerLock = un && /^providers\/codex\/package(?:-lock)?\.json$/.test(f);
  const community =
    un && /^\.github\/(?:PULL_REQUEST_TEMPLATE|ISSUE_TEMPLATE\/[a-zA-Z0-9_-]+)\.md$/.test(f);
  const source =
    un && /^src\/(core|ai|chat|learning|memory|projects|usage)\/[a-z0-9-]+\.cjs$/.test(f);
  const view =
    un && /^ui\/(app|brain|network|updates|workspace)\/[a-z0-9-]+\.(js|css|html)$/.test(f);
  const test = un && /^tests\/[a-z0-9-]+\.test\.cjs$/.test(f);
  const guide = un && /^docs\/[a-zA-Z0-9_-]+\.md$/.test(f);
  const extra =
    un &&
    [
      '.editorconfig',
      '.prettierignore',
      '.prettierrc.json',
      'ui/brain/cortex.b64',
      'scripts/Aanmelden Claude.cmd',
      'scripts/Aanmelden Copilot.cmd',
    ].includes(f);
  if (!providerLock && !community && !source && !view && !test && !guide && !extra) {
    if (
      !/^[a-zA-Z0-9._ -]+(\/[a-zA-Z0-9._ -]+)?$/.test(f) ||
      parts.some((x) => (x.startsWith('.') && x !== '.gitignore') || /[. ]$/.test(x))
    )
      return false;
    if (f.includes('/') && !(cv ? /^(scripts|lib|test|public)\// : /^providers\//).test(f))
      return false;
    if (
      f !== 'public/viral-snapshot.json' &&
      !/(\.gitignore|\.(js|cjs|mjs|cmd|ps1|py|html|css|md)|(^|\/)package(-lock)?\.json)$/.test(f)
    )
      return false;
  }
  let at = root;
  for (const part of parts) {
    if (/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part)) return false;
    at = path.join(at, part);
    if (fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink())
      throw Error('Bestandskoppeling gevonden bij ' + at);
  }
  return true;
}
async function update() {
  if (cv === un)
    throw Error('Plaats Bijwerken.cmd naast start-clipverse.cmd of Start Universe.cmd.');
  if (app && !un) throw Error('Update alleen beschikbaar voor Universe.');
  const clone = exists('.git');
  console.log('Controleren op updates voor ' + repo + ' ...');
  const api = 'https://api.github.com/repos/' + slug;
  const commit = JSON.parse(await download(api + '/commits/main')),
    sha = commit.sha;
  if (!/^[0-9a-f]{40}$/.test(sha)) throw Error('Onbekende versie.');
  if (app && !check && mode !== '--app-apply=' + sha)
    throw Error('De versie is veranderd. Controleer opnieuw.');
  function result(pending, count) {
    if (app)
      console.log(
        'UNIVERSE_UPDATE ' +
          JSON.stringify({
            pending,
            sha,
            count,
            zip: !clone,
            version: commit.commit?.message?.match(/\bv\d+\.\d+\.\d+\b/)?.[0],
          }),
      );
  }
  const lock = cv ? 'package-lock.json' : 'providers/package-lock.json',
    old = read(lock);
  const marker = path.join(
    process.env.LOCALAPPDATA,
    'ClipverseUpdates',
    crypto.createHash('sha256').update(root).digest('hex'),
  );
  const modules = path.join(path.dirname(lock), 'node_modules');
  if (app && exists(marker)) throw Error('Rond de eerdere installatie af met Bijwerken.cmd.');
  function dependencies() {
    if (!exists(marker)) return;
    console.log('Afhankelijkheden bijwerken ...');
    execFileSync('cmd.exe', ['/d', '/c', 'npm.cmd ci --ignore-scripts'], {
      cwd: path.dirname(lock),
      stdio: 'inherit',
    });
    fs.unlinkSync(marker);
  }
  if (!check && exists(marker)) {
    if (!(await ask())) return;
    dependencies();
  }
  if (clone) {
    if (
      git('branch', '--show-current') !== 'main' ||
      git('status', '--porcelain', '--untracked-files=no')
    )
      throw Error('Bewaar eerst je eigen wijzigingen en schakel naar main.');
    const head = git('rev-parse', 'HEAD');
    // GitHub can still point at an earlier release during a local rollout.
    let included = head === sha;
    if (!included) {
      try {
        included = git('merge-base', 'HEAD', sha) === sha;
      } catch {
        // A new remote commit may not exist locally yet.
      }
    }
    if (included) {
      result(false);
      return console.log('Je hebt de nieuwste versie.');
    }
    result(true);
    console.log('Nieuwe versie ' + sha.slice(0, 7) + '.');
    if (check || !(await ask())) return;
    git('fetch', '--no-tags', 'https://github.com/' + slug + '.git', 'main');
    if (git('rev-parse', 'FETCH_HEAD') !== sha) throw Error('Versie gewijzigd. Probeer opnieuw.');
    if (git('merge-base', 'HEAD', sha) !== git('rev-parse', 'HEAD'))
      throw Error('Lokale commits gevonden. Automatische update gestopt.');
    if (
      app &&
      git(
        'diff',
        '--name-only',
        'HEAD',
        sha,
        '--',
        'providers/package-lock.json',
        'providers/codex/package-lock.json',
      )
    )
      throw Error('Nieuwe afhankelijkheden. Sluit Universe en gebruik Bijwerken.cmd.');
    const bootstrap = !git('ls-files', 'Bijwerken.cmd');
    const copy = bootstrap && read('Bijwerken.cmd');
    if (bootstrap) {
      git('cat-file', '-e', sha + ':Bijwerken.cmd');
      fs.unlinkSync('Bijwerken.cmd');
    }
    try {
      git('merge', '--ff-only', '--no-overwrite-ignore', sha);
    } finally {
      if (copy && !exists('Bijwerken.cmd')) fs.writeFileSync('Bijwerken.cmd', copy);
    }
  } else {
    const { tree, truncated } = JSON.parse(
      await download(api + '/git/trees/' + sha + '?recursive=1'),
    );
    if (truncated || !tree?.length) throw Error('Onvolledige bestandenlijst.');
    const changes = [];
    for (const entry of tree) {
      if (entry.type === 'tree') continue;
      const f = entry.path;
      if (!safe(f) || !['100644', '100755'].includes(entry.mode))
        throw Error('Onverwacht bestand ' + f);
      const before = read(f);
      if (!before || hash(before) !== entry.sha) changes.push({ f, before, entry });
    }
    if (!changes.length) {
      result(false, 0);
      return console.log('Je hebt de nieuwste versie.');
    }
    const retired = [];
    if (
      app ||
      (un &&
        tree.some((item) => item.path === 'src/core/server.cjs') &&
        !exists('src/core/server.cjs'))
    ) {
      if (app && changes.some((c) => /^providers\/(codex\/)?package-lock\.json$/.test(c.f)))
        throw Error('Nieuwe afhankelijkheden. Sluit Universe en gebruik Bijwerken.cmd.');
      // A ZIP has no local Git index. Never replace an unrecognized edit on one click.
      const tag = read('VERSIES.md')
        ?.toString('utf8')
        .match(/^## (v\d+\.\d+\.\d+)/m)?.[1];
      if (app && !tag) throw Error('Lokale versie onbekend. Gebruik Bijwerken.cmd.');
      const oldTree = tag
        ? JSON.parse(await download(api + '/git/trees/' + tag + '?recursive=1'))
        : { tree: [] };
      if (oldTree.truncated || !oldTree.tree || (app && !oldTree.tree.length))
        throw Error('Lokale versie kon niet worden gecontroleerd.');
      const known = new Map(oldTree.tree.map((item) => [item.path, item.sha]));
      if (app && changes.some((c) => c.before && known.get(c.f) !== hash(c.before)))
        throw Error('Eigen wijzigingen gevonden. Bewaar die eerst of gebruik Bijwerken.cmd.');
      // Only archive unmodified files from the exact earlier release. Never scan local projects.
      const current = new Set(tree.map((item) => item.path));
      for (const [f, digest] of known) {
        if (current.has(f) || f.includes('/') || !safe(f) || !/\.(cjs|html|md|cmd)$/i.test(f))
          continue;
        const before = read(f);
        if (before && hash(before) === digest) retired.push({ f, before });
      }
      result(true, changes.length + retired.length);
    }
    if (retired.length)
      console.log(
        'Naar de reservekopie (' + retired.length + '): ' + retired.map((c) => c.f).join(', '),
      );
    console.log(
      'Gewijzigde of ontbrekende bestanden (' + changes.length + ')',
      changes.map((c) => c.f).join(', '),
    );
    console.log(
      'Ook eigen wijzigingen hierin worden vervangen. De oude bestanden krijgen een reservekopie.',
    );
    if (check || !(await ask())) return;
    const todo = [...changes];
    await Promise.all(
      Array.from({ length: 5 }, async () => {
        while (todo.length) {
          const c = todo.pop();
          c.next = await download(
            'https://raw.githubusercontent.com/' + slug + '/' + sha + '/' + encodeURI(c.f),
          );
          if (hash(c.next) !== c.entry.sha) throw Error('Bestandscontrole mislukt voor ' + c.f);
        }
      }),
    );
    const backup = path.join(process.env.LOCALAPPDATA, 'ClipverseUpdates', repo + '-' + Date.now());
    console.log('Reservekopie: ' + backup);
    for (const c of [...changes, ...retired])
      if (c.before) {
        const dest = path.join(backup, c.f);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, c.before, { flag: 'wx' });
      }
    const done = [];
    try {
      for (const c of changes) {
        if (!safe(c.f) || !(c.before ? same(read(c.f), c.before) : !exists(c.f)))
          throw Error('Bestand gewijzigd tijdens update: ' + c.f);
        fs.mkdirSync(path.dirname(c.f), { recursive: true });
        const tmp = c.f + '.' + crypto.randomUUID();
        fs.writeFileSync(tmp, c.next, { flag: 'wx' });
        fs.renameSync(tmp, c.f);
        done.push(c);
      }
      for (const c of retired) {
        if (!safe(c.f) || !same(read(c.f), c.before))
          throw Error('Bestand gewijzigd tijdens update: ' + c.f);
        fs.unlinkSync(c.f);
        done.push(c);
      }
    } catch (e) {
      for (const c of done.reverse())
        if (c.before) fs.writeFileSync(c.f, c.before);
        else fs.unlinkSync(c.f);
      throw e;
    }
  }
  if (!same(old, read(lock)) && exists(modules)) {
    fs.mkdirSync(path.dirname(marker), { recursive: true });
    fs.writeFileSync(marker, 'pending');
    dependencies();
  }
  console.log(
    'Bijgewerkt naar ' +
      sha.slice(0, 7) +
      '. Start de app via ' +
      (cv ? 'start-clipverse.cmd' : 'Start Universe.cmd') +
      '.',
  );
}
update().catch((e) => {
  console.error('Bijwerken gestopt. ' + e.message);
  process.exitCode = 1;
});
