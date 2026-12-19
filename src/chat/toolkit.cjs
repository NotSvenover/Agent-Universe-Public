const fs = require('node:fs'),
  path = require('node:path');
const root = path.join(process.env.LOCALAPPDATA || require('node:os').homedir(), 'UniverseTools');
const bin = path.join(root, '.venv', 'Scripts');
const run = require('node:util').promisify(require('node:child_process').execFile);
const toolPaths = {
  design: 'skills/design-dna/scripts/measure-colors.mjs',
  stickman: 'video/skills/directing-stickman-videos/scripts/autopilot.mjs',
  skills: 'CATALOG.md',
  markdown: '.venv/Scripts/markitdown.exe',
};
function tool(name) {
  return path.join(root, toolPaths[name]);
}
const options = {
  windowsHide: true,
  timeout: 25000,
  maxBuffer: 1600000,
  env: { ...process.env, PYTHONUTF8: '1', PATH: bin + path.delimiter + process.env.PATH },
};
async function convert(file, ext) {
  if (!['pdf', 'docx', 'pptx', 'xlsx'].includes(ext) || !fs.existsSync(tool('markdown'))) return '';
  const { stdout } = await run(tool('markdown'), ['-x', '.' + ext, file], options);
  return stdout.trim();
}
function catalog(text, q) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return 'Typ /skills gevolgd door een zoekwoord, bijvoorbeeld debugging.';
  return (
    text
      .split(/\r?\n/)
      .filter(
        (s) =>
          s.startsWith('| ' + String.fromCharCode(96)) &&
          terms.every((t) => s.toLowerCase().includes(t)),
      )
      .sort(
        (a, b) =>
          Number(b.split('|')[1].includes(terms[0])) - Number(a.split('|')[1].includes(terms[0])),
      )
      .slice(0, 8)
      .map((s) => s.split('|').slice(1, 4).join(' · ').slice(0, 330))
      .join('\n\n') || 'Geen resultaten in de lokale catalogus.'
  );
}
async function docs(q, request = fetch) {
  const [library, ...rest] = q.trim().split(/\s+/);
  const query = rest.join(' ');
  if (!library || !query || q.length > 500 || require('../core/vault.cjs').scrub(q) !== q)
    throw Error('Gebruik /context7 bibliotheek vraag, zonder sleutels en maximaal 500 tekens.');
  const byId = /^\/[\w.-]+\/[\w./-]+$/.test(library);
  const params = byId
    ? { name: 'query-docs', arguments: { query, libraryId: library } }
    : { name: 'resolve-library-id', arguments: { query, libraryName: library } };
  const res = await request('https://mcp.context7.com/mcp', {
    method: 'POST',
    redirect: 'error',
    headers: { Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'tools/call', id: 1, params }),
    signal: AbortSignal.timeout(18000),
  });
  if (!res.ok) throw Error('Context7 HTTP ' + res.status);
  const raw = await res.text();
  const result = JSON.parse(
    raw
      .split(/\r?\n/)
      .find((s) => s.startsWith('data:'))
      ?.slice(5) || raw,
  );
  const value = result.result?.content
    ?.map((c) => c.text)
    .filter(Boolean)
    .join('\n');
  if (!value || result.result?.isError)
    throw Error('Context7 gaf geen bruikbare documentatie. Controleer je limiet.');
  return (
    (byId ? '' : 'Gebruik de gevonden ID met /context7 /owner/project vraag.\n') +
    value.slice(0, 8000)
  );
}
async function answer(name, q, media = []) {
  if (name === 'tools')
    return (
      Object.keys(toolPaths)
        .map((k) => '/' + k + ' · ' + (fs.existsSync(tool(k)) ? 'aanwezig' : 'ontbreekt'))
        .join('\n') + '\n/context7 · externe dienst, alleen je zoekopdracht wordt verstuurd'
    );
  if (name === 'context7') return docs(q);
  if (!fs.existsSync(tool(name))) throw Error('Deze lokale tool ontbreekt op deze pc.');
  if (name === 'skills') return catalog(fs.readFileSync(tool(name), 'utf8'), q);
  if (name === 'markdown') {
    if (media.length !== 1 || !media[0].document) throw Error('Voeg één document bij.');
    return require('./media-chat.cjs').context(media).slice(0, 14000);
  }
  if (name === 'design') {
    if (media.length !== 1 || media[0].video || media[0].document)
      throw Error('Voeg één screenshot bij voor Design DNA.');
    const frame = require('./media-chat.cjs').frames(media[0])[0];
    const data = JSON.parse((await run(process.execPath, [tool(name), frame], options)).stdout);
    return (
      'Design DNA · kleuren en aandeel\n' +
      data.palette.map((p) => p.hex + ' · ' + (100 * p.coverage).toFixed(1) + '%').join('\n')
    );
  }
  if (name === 'stickman') {
    const [style = 'B3', ratio = '9:16'] = q ? q.split(/\s+/) : [];
    if (!/^B[1-6]$/.test(style) || !['9:16', '16:9'].includes(ratio))
      throw Error('Kies bijvoorbeeld /stickman B3 9:16.');
    return (
      await run(
        process.execPath,
        [tool(name), 'workflow', '--style', style, '--ratio', ratio],
        options,
      )
    ).stdout.slice(0, 6000);
  }
}
module.exports = { answer, convert, docs, catalog };
