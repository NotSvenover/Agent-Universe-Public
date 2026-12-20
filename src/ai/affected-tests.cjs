const fs = require('node:fs');
const path = require('node:path');
const source = require('../projects/project-files.cjs');

// Recheck existing chapter contracts before committing the candidate to progress.json.
async function verify(dest, edits, signal, runTest, original) {
  if (!edits.length) return;
  const tests = path.join(dest, 'tests');
  const touched = new Set(edits.map((e) => e.name));
  for (const name of fs.readdirSync(tests)) {
    if (!/^self-\d+-\d+\.test\.cjs$/.test(name)) continue;
    signal.throwIfAborted();
    const file = path.join(tests, name);
    if (!fs.lstatSync(file).isFile()) throw Error('Ongeldige gedragstest');
    const body = fs.readFileSync(file, 'utf8');
    if (body === original) continue;
    const paths = [...body.matchAll(/['"]\.\.\/((?:src|ui)\/[^'"]+)['"]/g)].map((m) => m[1]);
    const affected = paths.filter((n) => touched.has(n));
    if (!affected.length) continue;
    try {
      if (!(await runTest(dest, signal, body))) throw Error('Geen testbewijs');
    } catch (e) {
      signal.throwIfAborted();
      const reason = String(e.message).replaceAll(dest, '[test]').slice(0, 400);
      throw Error(
        'Regression in ' +
          name +
          ' for ' +
          affected.join(', ') +
          '. Preserve existing behavior and tests. ' +
          (source.privateText(reason) ? 'Test failed' : reason),
      );
    }
  }
}
module.exports = { verify };
