const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process'),
  crypto = require('node:crypto'),
  z = require('node:zlib');
const branch = 'refs/heads/universe-sync';
const remote = 'https://github.com/NotSvenover/Agent-Universe.git';
function encrypt(obj, key) {
  const nonce = crypto.randomBytes(12),
    c = crypto.createCipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), nonce);
  const data = Buffer.concat([c.update(z.gzipSync(JSON.stringify(obj))), c.final()]);
  return Buffer.concat([nonce, c.getAuthTag(), data]);
}
function decrypt(buf, key) {
  try {
    const c = crypto.createDecipheriv(
      'aes-256-gcm',
      Buffer.from(key, 'base64url'),
      buf.subarray(0, 12),
    );
    c.setAuthTag(buf.subarray(12, 28));
    const data = JSON.parse(
      z.gunzipSync(Buffer.concat([c.update(buf.subarray(28)), c.final()]), {
        maxOutputLength: 48000000,
      }),
    );
    if (data.version !== 1) throw Error();
    return data;
  } catch {
    throw Error('Koppelcode onjuist of synchronisatiebestand beschadigd.');
  }
}
function store(dir, origin = remote) {
  const cwd = path.join(dir, 'sync-cache.git');
  fs.mkdirSync(cwd, { recursive: true });
  function git(args, input) {
    return new Promise((ok, no) => {
      const child = cp.execFile(
        'git',
        args,
        {
          cwd,
          windowsHide: true,
          timeout: 65000,
          maxBuffer: 50000000,
          encoding: 'buffer',
          env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
        },
        (err, out) =>
          err
            ? no(
                Error(
                  'Git niet bereikbaar of update elders. Controleer Git en je GitHub-aanmelding.',
                ),
              )
            : ok(out),
      );
      child.stdin.on('error', () => {});
      child.stdin.end(input);
    });
  }
  async function pull() {
    if (!fs.existsSync(path.join(cwd, 'HEAD'))) await git(['init', '--bare']);
    const ref = (await git(['ls-remote', origin, branch])).toString().trim();
    if (!ref) return {};
    const tip = ref.split(/\s/)[0];
    if (/^[a-f0-9]{40}$/.test(tip)) {
      try {
        return { head: tip, buf: await git(['show', tip + ':universe.bin']) };
      } catch {}
    }
    await git(['fetch', '--no-tags', '--depth=1', origin, branch]);
    const head = (await git(['rev-parse', 'FETCH_HEAD'])).toString().trim();
    return { head, buf: await git(['show', head + ':universe.bin']) };
  }
  async function push(head, bytes) {
    const blob = (await git(['hash-object', '-w', '--stdin'], bytes)).toString().trim();
    const tree = (await git(['mktree'], '100644 blob ' + blob + '\tuniverse.bin\n'))
      .toString()
      .trim();
    const commit = (
      await git([
        '-c',
        'user.name=Universe',
        '-c',
        'user.email=universe@localhost',
        'commit-tree',
        tree,
        ...(head ? ['-p', head] : []),
        '-m',
        'Encrypted device snapshot',
      ])
    )
      .toString()
      .trim();
    await git(['push', origin, commit + ':' + branch]);
    return commit;
  }
  return { pull, push };
}
module.exports = { store, encrypt, decrypt };
