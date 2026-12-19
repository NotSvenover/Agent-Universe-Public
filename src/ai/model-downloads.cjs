const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { Transform, Readable } = require('node:stream');
const root = require('../core/root.cjs');

// Naam, opslagmap op Hugging Face, revisie, bestand, aantal bytes en SHA-256.
const manifest = [
  [
    'qwen',
    'Qwen/Qwen3-4B-GGUF',
    'bc640142c66e1fdd12af0bd68f40445458f3869b',
    'Qwen3-4B-Q4_K_M.gguf',
    2497280256,
    '7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5',
  ],
  [
    'gemma',
    'bartowski/google_gemma-3-4b-it-GGUF',
    '71506238f970075ca85125cd749c28b1b0eee84e',
    'google_gemma-3-4b-it-Q4_K_M.gguf',
    2489758112,
    '4996030242583a40aa151ff93f49ed787ac8c25e4120c3ae4588b2e2a7d1ae94',
  ],
  [
    'coder',
    'Qwen/Qwen2.5-Coder-3B-Instruct-GGUF',
    'f74adce6aa16316c625447af059dbebe4983757c',
    'qwen2.5-coder-3b-instruct-q4_k_m.gguf',
    2104932800,
    '724fb256bec1ff062b2f65e4569e871ad2e95ab2a3989723d1769c54294730b7',
  ],
  [
    'coder7',
    'Qwen/Qwen2.5-Coder-7B-Instruct-GGUF',
    '13fb94bfda8c8cf22497dc57b78f391a9acb426a',
    'qwen2.5-coder-7b-instruct-q4_k_m.gguf',
    4683073536,
    '509287f78cb4d4cf6b3843734733b914b2c158e43e22a7f4bf5e963800894d3c',
  ],
  [
    'mistral',
    'bartowski/Mistral-7B-Instruct-v0.3-GGUF',
    '61fd4167fff3ab01ee1cfe0da183fa27a944db48',
    'Mistral-7B-Instruct-v0.3-Q4_K_M.gguf',
    4372812000,
    '1270d22c0fbb3d092fb725d4d96c457b7b687a5f5a715abe1e818da303e562b6',
  ],
  [
    'deepseek',
    'bartowski/DeepSeek-R1-Distill-Qwen-7B-GGUF',
    '361004151d4f4f6b446dc5e6d46fbf4422a80d5f',
    'DeepSeek-R1-Distill-Qwen-7B-Q4_K_M.gguf',
    4683073504,
    '731ece8d06dc7eda6f6572997feb9ee1258db0784827e642909d9b565641937b',
  ],
].map(([key, repo, rev, file, size, hash]) => ({ key, repo, rev, file, size, hash }));

function create({ base = root, list = manifest, get = fetch, refresh = () => {} } = {}) {
  const folder = path.join(base, 'providers', 'models');
  const target = (m) => path.join(folder, m.key + '.gguf');
  const present = (m) => fs.lstatSync(target(m), { throwIfNoEntry: false });
  const state = { message: '', bytes: 0, current: '', ok: null };
  let job;
  const status = () => ({
    ...state,
    busy: !!job,
    missing: list.reduce((n, m) => n + (present(m)?.size === m.size ? 0 : m.size), 0),
    files: list.map((m) => ({ key: m.key, size: m.size, present: present(m)?.size === m.size })),
  });
  async function one(m, signal) {
    signal.throwIfAborted();
    const file = target(m),
      old = present(m);
    const digest = crypto.createHash('sha256');
    Object.assign(state, {
      current: m.key,
      bytes: 0,
      total: m.size,
      message: old ? 'Controleren' : 'Downloaden',
    });
    if (old) {
      if (!old.isFile() || old.size !== m.size)
        throw Error('Ander lokaal bestand. Controleer het en bewaar eerst een kopie.');
      for await (const block of fs.createReadStream(file, { signal })) {
        digest.update(block);
        state.bytes += block.length;
      }
      if (digest.digest('hex') !== m.hash)
        throw Error('Deze lokale versie wijkt af. Het bestand is behouden.');
      return;
    }
    const link = 'https://huggingface.co/' + m.repo + '/resolve/' + m.rev + '/' + m.file;
    const response = await get(link, { signal, referrerPolicy: 'no-referrer' });
    if (response.status !== 200 || !response.body || !response.url.startsWith('https://')) {
      await response.body?.cancel();
      throw Error('Download niet beschikbaar. Controleer de verbinding en modelpagina.');
    }
    const tmp = file + '.' + crypto.randomUUID() + '.part';
    try {
      const check = new Transform({
        transform(chunk, _, done) {
          state.bytes += chunk.length;
          if (state.bytes > m.size) return done(Error('Meer bytes dan verwacht.'));
          digest.update(chunk);
          done(null, chunk);
        },
      });
      await pipeline(
        Readable.fromWeb(response.body, { signal }),
        check,
        fs.createWriteStream(tmp, { flags: 'wx', mode: 0o600 }),
        { signal },
      );
      if (state.bytes !== m.size || digest.digest('hex') !== m.hash)
        throw Error('Bestandscontrole mislukt. Probeer opnieuw.');
      signal.throwIfAborted();
      fs.linkSync(tmp, file); // Eén atomaire stap, zonder een bestaand model te vervangen.
      refresh();
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
  async function run(signal) {
    fs.mkdirSync(folder, { recursive: true });
    if (fs.lstatSync(folder).isSymbolicLink()) throw Error('Controleer de lokale modellenmap.');
    const disk = fs.statfsSync(folder),
      nodig = status().missing;
    if (nodig && disk.bavail * disk.bsize < nodig + 1024 ** 3)
      throw Error('Te weinig vrije schijfruimte. Houd 1 GiB extra vrij.');
    for (const m of list) await one(m, signal);
  }
  function start() {
    if (job) throw Error('De modelcontrole loopt al.');
    job = new AbortController();
    const signal = job.signal;
    Object.assign(state, { message: 'Voorbereiden', ok: null, current: '', bytes: 0 });
    run(signal)
      .then(() => {
        Object.assign(state, {
          message: 'Alle modellen zijn gecontroleerd.',
          ok: true,
          current: '',
        });
      })
      .catch((e) => {
        const note = signal.aborted
          ? 'Gestopt. Voltooide modellen blijven staan.'
          : e.code || e instanceof TypeError
            ? 'Controleer verbinding, schrijfrechten en schijfruimte.'
            : e.message;
        Object.assign(state, { message: note, ok: false });
      })
      .finally(() => {
        job = null;
      });
    return status();
  }
  return {
    status,
    start,
    cancel() {
      job?.abort();
      return status();
    },
  };
}
module.exports = { manifest, create };
