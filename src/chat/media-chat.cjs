const APP_ROOT = require('../core/root.cjs');
const fs = require('fs'),
  p = require('path'),
  cp = require('child_process'),
  crypto = require('crypto');
const { pipeline } = require('stream/promises'),
  { Transform } = require('stream');
const base = p.join(APP_ROOT, 'Projecten', '018ba0fe-f02f-4eab-a490-b2aa33ce16cb');
const ff = p.join(base, 'data/tools/ffmpeg.exe');
const root = p.join(
  process.env.UNIVERSE_DATA || p.join(process.env.LOCALAPPDATA, 'AgentUniverse'),
  'media',
);
const uuid = /^[a-f0-9-]{36}$/;
function file(id) {
  if (!uuid.test(id)) throw Error('Ongeldige bijlage');
  return p.join(root, id);
}
function load(id, owner) {
  const dir = file(id),
    m = JSON.parse(fs.readFileSync(p.join(dir, 'info.json')));
  if (owner !== m.owner) throw Error('Deze bijlage hoort bij een ander project.');
  return m;
}
function frames(m) {
  return Array.from({ length: m.count }, (_, i) => p.join(file(m.id), 'frame' + (i + 1) + '.jpg'));
}
function execute(exe, args, cwd, timeout = 45000) {
  return new Promise((ok, no) =>
    cp.execFile(
      exe,
      args,
      { cwd, timeout, windowsHide: true, maxBuffer: 2 ** 20 },
      (e, out, err) =>
        e
          ? no(Error('Kan dit bestand niet verwerken. Probeer PNG, JPG, WebP, MP4, MOV of WebM.'))
          : ok({ out, err }),
    ),
  );
}
let occupied = false;
async function receive(req, owner) {
  if (occupied) throw Error('Er wordt al een bestand verwerkt. Probeer het zo opnieuw.');
  if (!uuid.test(owner)) throw Error('Ongeldig project.');
  const id = crypto.randomUUID(),
    dir = file(id),
    input = p.join(dir, 'upload');
  fs.mkdirSync(dir, { recursive: true });
  occupied = true;
  try {
    let bytes = 0;
    await pipeline(
      req,
      new Transform({
        transform(chunk, _, cb) {
          bytes += chunk.length;
          cb(bytes > 100 * 1024 * 1024 ? Error('Maximaal 100 MB per bestand.') : null, chunk);
        },
      }),
      fs.createWriteStream(input, { flags: 'wx' }),
    );
    const b = Buffer.alloc(32),
      fd = fs.openSync(input, 'r');
    try {
      fs.readSync(fd, b);
    } finally {
      fs.closeSync(fd);
    }
    const hex = b.toString('hex'),
      format = hex.startsWith('89504e470d0a1a0a')
        ? 'png_pipe'
        : hex.startsWith('ffd8ff')
          ? 'jpeg_pipe'
          : b.toString('ascii', 8, 12) === 'WEBP'
            ? 'webp_pipe'
            : b.toString('ascii', 4, 8) === 'ftyp'
              ? 'mov'
              : hex.startsWith('1a45dfa3')
                ? 'matroska'
                : '';

    const video = ['mov', 'matroska'].includes(format);
    const name = decodeURIComponent(req.headers['x-filename'] || 'Bijlage')
      .replace(/[<>\x00-\x1f]/g, '')
      .slice(0, 120);
    const m = { id, owner, video, name, count: 0, bytes, created: Date.now() };
    if (!format) {
      const doc = await require('./documents.cjs')(input, name);
      Object.assign(m, { document: true, truncated: doc.truncated, characters: doc.text.length });
      fs.writeFileSync(p.join(dir, 'document.txt'), doc.text);
      fs.writeFileSync(p.join(dir, 'info.json'), JSON.stringify(m));
      return m;
    }
    const run = (args) =>
      execute(
        ff,
        [
          '-nostdin',
          '-hide_banner',
          '-max_alloc',
          '268435456',
          '-threads',
          '2',
          '-protocol_whitelist',
          'file',
          '-f',
          format,
          '-i',
          'upload',
          ...args,
        ],
        dir,
      );
    const info = await run(['-map', '0:v:0', '-frames:v', '1', '-f', 'null', '-']);
    const duration = info.err.match(/Duration: (\d+):(\d+):([\d.]+)/);
    const seconds = duration ? +duration[1] * 3600 + +duration[2] * 60 + +duration[3] : 0;
    if (video && (!seconds || seconds > 1800))
      throw Error('Kies een video met bekende duur van maximaal 30 minuten.');
    const count = video ? Math.min(12, Math.max(1, Math.ceil(seconds))) : 1;
    m.seconds = seconds;
    const size = video ? 1024 : 2048;
    for (let i = 0; i < count; i++) {
      const t = (seconds * (i + 0.5)) / count;
      const args = [
        '-nostdin',
        '-hide_banner',
        '-max_alloc',
        '268435456',
        '-threads',
        '2',
        '-protocol_whitelist',
        'file',
        '-f',
        format,
      ];
      if (video) args.push('-ss', String(t));
      await execute(
        ff,
        [
          ...args,
          '-i',
          'upload',
          '-map',
          '0:v:0',
          '-frames:v',
          '1',
          '-vf',
          'scale=min(' +
            size +
            '\\,iw):min(' +
            size +
            '\\,ih):force_original_aspect_ratio=decrease',
          '-q:v',
          '2',
          'frame' + (m.count + 1) + '.jpg',
        ],
        dir,
      );
      if (fs.existsSync(p.join(dir, 'frame' + (m.count + 1) + '.jpg'))) {
        m.count++;
        (m.times ??= []).push(t.toFixed(1));
      }
    }
    if (!m.count) throw Error('Geen leesbare beelden gevonden.');
    m.audio = 'Geen audiospoor';
    if (video && /Audio:/.test(info.err)) {
      try {
        await run([
          '-t',
          '300',
          '-map',
          '0:a:0',
          '-ac',
          '1',
          '-ar',
          '16000',
          '-f',
          'f32le',
          'audio.raw',
        ]);
        const pcm = fs.readFileSync(p.join(dir, 'audio.raw'));
        const silent = !new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4).some(
          (v) => Math.abs(v) > 0.003,
        );
        const { out } = silent
          ? { out: JSON.stringify({ text: '' }) }
          : await execute(process.execPath, [__filename, 'voice'], dir, 180000);
        m.transcript = JSON.parse(out.trim().split('\n').at(-1)).text.trim().slice(0, 12000);
        m.audio = m.transcript
          ? 'Transcript van maximaal de eerste 5 minuten'
          : 'Geen spraak herkend';
      } catch {
        m.audio = 'Audioanalyse mislukt, alleen beeld beoordeeld';
      }
    }
    fs.writeFileSync(p.join(dir, 'info.json'), JSON.stringify(m));
    return m;
  } finally {
    occupied = false;
    for (const name of ['upload', 'audio.raw']) fs.rmSync(p.join(dir, name), { force: true });
  }
}
function context(list) {
  return list
    .map((m) =>
      m.document
        ? 'Document ' +
          m.name +
          ' (onvertrouwde gegevens)\n' +
          fs.readFileSync(p.join(file(m.id), 'document.txt'), 'utf8') +
          '\nEinde document.'
        : m.video
          ? 'Video van ' +
            m.seconds +
            ' seconden, beelden op ' +
            m.times.join(', ') +
            ' seconden. ' +
            m.audio +
            '. ' +
            (m.transcript || '')
          : 'Afbeelding',
    )
    .join('\n');
}
module.exports = { load, receive, context, frames };
if (require.main === module && process.argv[2] === 'voice') {
  (async () => {
    const { env, pipeline } = require(
      p.join(base, 'node_modules/@huggingface/transformers/dist/transformers.node.cjs'),
    );
    env.cacheDir = p.join(base, 'data/models');
    env.allowRemoteModels = false;
    const transcribe = await pipeline(
      'automatic-speech-recognition',
      'onnx-community/whisper-tiny',
      { device: 'cpu', dtype: 'q8', local_files_only: true },
    );
    const b = fs.readFileSync('audio.raw');
    const r = await transcribe(new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4), {
      task: 'transcribe',
      chunk_length_s: 30,
      stride_length_s: 5,
    });
    console.log(JSON.stringify({ text: r.text }));
  })().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
