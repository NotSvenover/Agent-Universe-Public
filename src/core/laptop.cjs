const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process');
const id = '018ba0fe-f02f-4eab-a490-b2aa33ce16cb';
const remote = 'https://github.com/NotSvenover/Clipverse.git';
let syncing = false;
function git(cwd, ...args) {
  return new Promise((ok, no) =>
    cp.execFile(
      'git',
      ['-c', 'core.hooksPath=NUL', ...args],
      {
        cwd,
        timeout: 120000,
        windowsHide: true,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      },
      (err, out) => {
        if (err)
          return no(
            Error(
              err.code === 'ENOENT'
                ? 'Installeer Git voor Windows.'
                : 'Git kon deze stap niet uitvoeren. Controleer je GitHub-aanmelding en lokale branch.',
            ),
          );
        ok(out.trim());
      },
    ),
  );
}
async function sync({ base, jobs, allJobs, projects, running, save }) {
  if (syncing) throw Error('Ophalen is al bezig.');
  syncing = true;
  try {
    const parent = path.join(base, 'Projecten'),
      folder = path.join(parent, id);
    const check = () => {
      const root = allJobs().find((j) => j.id === id);
      if (projects.state().trash.some((j) => j.id === id))
        throw Error('Herstel Clipverse eerst uit de prullenbak.');
      if (root && root.project !== folder)
        throw Error('De bestaande projectmap hoort bij een andere installatie.');
      if (
        allJobs().some(
          (j) =>
            (j.rootId || j.id) === id &&
            (running.has(j.id) || ['Bezig', 'Gepauzeerd'].includes(j.state)),
        ) ||
        projects.state().waiting.some((j) => j.root === id)
      )
        throw Error('Rond eerst de actieve of geplande opdrachten af.');
    };
    check();
    fs.mkdirSync(parent, { recursive: true });
    if (fs.lstatSync(parent).isSymbolicLink()) throw Error('Gebruik een gewone projectmap.');
    const info = fs.lstatSync(folder, { throwIfNoEntry: false });
    if (!info) {
      const staging = fs.mkdtempSync(path.join(parent, '.clipverse-'));
      await git(staging, 'clone', '--branch', 'main', '--single-branch', remote, '.');
      check();
      if (fs.existsSync(folder)) throw Error('Projectmap is veranderd.');
      fs.renameSync(staging, folder);
    } else {
      if (
        !info.isDirectory() ||
        info.isSymbolicLink() ||
        !fs.lstatSync(path.join(folder, '.git'), { throwIfNoEntry: false })?.isDirectory()
      )
        throw Error('Bestaande map zonder Git. Er is niets overschreven.');
      async function verify() {
        if (
          (await git(folder, 'remote', 'get-url', 'origin')) !== remote ||
          (await git(folder, 'branch', '--show-current')) !== 'main'
        )
          throw Error('Controleer de bron en kies eerst de branch main.');
        if (await git(folder, 'status', '--porcelain'))
          throw Error('Lokale wijzigingen gevonden. Commit ze eerst.');
      }
      await verify();
      await git(folder, 'fetch', '--no-tags', remote, 'refs/heads/main');
      const target = await git(folder, 'rev-parse', 'FETCH_HEAD');
      await verify();
      check();
      if ((await git(folder, 'rev-list', '--count', target + '..HEAD')) !== '0')
        throw Error('Er zijn lokale commits. Vergelijk je wijzigingen eerst in GitHub Desktop.');
      await git(folder, 'merge', '--ff-only', '--no-overwrite-ignore', target);
    }
    const hash = await git(folder, 'rev-parse', '--short', 'HEAD');
    if (!allJobs().some((j) => j.id === id)) {
      jobs.unshift({
        id,
        project: folder,
        title: 'CLIPVERSE',
        created: Date.now(),
        state: 'Klaar',
        empty: true,
        task: 'CLIPVERSE',
        team: [
          { name: 'Commander', role: 'Coördinatie', model: 'gpt-6-luna', state: 'Klaar', stage: 0 },
        ],
      });
      save();
    }
    return { id, hash };
  } finally {
    syncing = false;
  }
}
module.exports = { sync, id };
