const fs = require('node:fs'),
  path = require('node:path');
const exts =
  'txt md csv tsv json jsonl xml yaml yml log html css js cjs mjs jsx ts tsx py java go rs rb php lua sql cs cpp c h ps1 sh ini toml srt vtt pdf docx xlsx pptx'.split(
    ' ',
  );
async function extract(file, ext) {
  const data = fs.readFileSync(file);
  if (ext === 'pdf') {
    const { getDocument } = await import(
      '../../providers/node_modules/pdfjs-dist/legacy/build/pdf.mjs'
    );
    const loading = getDocument({
      data: new Uint8Array(data),
      useSystemFonts: false,
      isEvalSupported: false,
      verbosity: 0,
    });
    const doc = await loading.promise;
    let text = '';
    for (let i = 1; i <= doc.numPages && text.length < 100000; i++) {
      const page = await doc.getPage(i);
      text +=
        '\nPagina ' +
        i +
        '\n' +
        (await page.getTextContent()).items.map((x) => x.str + (x.hasEOL ? '\n' : ' ')).join('');
      page.cleanup();
    }
    await loading.destroy();
    return text;
  }
  if (['docx', 'xlsx', 'pptx'].includes(ext)) {
    const { unzipSync } = require('../../providers/node_modules/fflate');
    let bytes = 0;
    const files = unzipSync(data, {
      filter: (f) => {
        if (
          !/^(word\/document|xl\/sharedStrings|xl\/worksheets\/sheet\d+|ppt\/slides\/slide\d+)\.xml$/.test(
            f.name,
          )
        )
          return false;
        if ((bytes += f.originalSize) > 32000000) throw Error();
        return true;
      },
    });
    const xml = (b) => Buffer.from(b || []).toString();
    const clean = (s) =>
      s
        .replace(/<\/(?:w:p|a:p|row)>/g, '\n')
        .replace(/<[^>]*>/g, '')
        .replaceAll('&amp;', '&')
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>');
    const table = Array.from(
      xml(files['xl/sharedStrings.xml']).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g),
      (m) => clean(m[1]),
    );
    return Object.keys(files)
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
      .filter((n) => !n.includes('sharedStrings'))
      .map(
        (n) =>
          n +
          '\n' +
          clean(
            xml(files[n]).replace(
              /<c\b([^>]*)>([\s\S]*?)<\/c>/g,
              (_, a, v) => (a.includes('t="s"') ? table[Number(clean(v))] || '' : v) + '\t',
            ),
          ),
      )
      .join('\n');
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(data);
  if (text.includes('\0')) throw Error();
  return text;
}
if (require.main === module) {
  extract(process.argv[2], process.argv[3])
    .then((text) => process.stdout.write(JSON.stringify(text.slice(0, 100001))))
    .catch(() => (process.exitCode = 1));
}
module.exports = async (input, name) => {
  const ext = path.extname(name).slice(1).toLowerCase();
  if (!exts.includes(ext) || /secret|password|credential|\.env\b/i.test(name))
    throw Error('Kies een tekst-, code-, Office-, PDF- of mediabestand zonder geheimen.');
  if (fs.statSync(input).size > 16 * 1024 * 1024)
    throw Error('Documenten mogen maximaal 16 MB zijn.');
  const markdown = await require('./toolkit.cjs')
    .convert(input, ext)
    .catch(() => '');
  const raw = markdown
    ? JSON.stringify(markdown)
    : await new Promise((ok, no) =>
        require('child_process').execFile(
          process.execPath,
          ['--max-old-space-size=320', __filename, input, ext],
          { windowsHide: true, timeout: 25000, maxBuffer: 1200000 },
          (e, out) =>
            e
              ? no(
                  Error(
                    'Document onleesbaar of beveiligd. Controleer het formaat en de installatie in providers.',
                  ),
                )
              : ok(out),
        ),
      );
  const text = JSON.parse(raw);
  if (!text.trim()) throw Error('Geen leesbare tekst gevonden. Stuur bij scans een afbeelding.');
  if (require('../core/vault.cjs').scrub(text) !== text)
    throw Error('Dit bestand lijkt een sleutel te bevatten. Verwijder deze eerst.');
  return { document: true, text: text.slice(0, 100000), truncated: text.length > 100000 };
};
