const fs = require('node:fs');
const path = require('node:path');
const source = require('../projects/project-files.cjs');

// Recheck existing chapter contracts before committing the candidate to progress.json.
async function verify(dest, edits, signal, runTest, original) {
  if (!edits.length) return;
  const tests = path.join(dest, 'tests');
  const touched = new Set(edits.map((e) => e.name));
  const system = require('../projects/system-tests.cjs');
  const suite = fs.readdirSync(tests);
  const related = suite.filter((name) => {
    if (!system.valid(name)) return false;
    const file = path.join(tests, name);
    if (!fs.lstatSync(file).isFile()) throw Error('Ongeldige systeemtest');
    return system.dependencies(fs.readFileSync(file, 'utf8')).some((n) => touched.has(n));
  });
  if (related.length) await runTest(dest, signal, undefined, related);
  const checks = [];
  for (const name of suite) {
    if (!/^self-\d+-\d+\.test\.cjs$/.test(name)) continue;
    signal.throwIfAborted();
    const file = path.join(tests, name);
    if (!fs.lstatSync(file).isFile()) throw Error('Ongeldige gedragstest');
    const body = fs.readFileSync(file, 'utf8');
    if (body === original) continue;
    const paths = system.dependencies(body);
    const affected = paths.filter((n) => touched.has(n));
    if (!affected.length) continue;
    checks.push({ name, body, affected });
  }
  await require('./chapter-checks.cjs').pairs(
    checks,
    async ({ name, body, affected }) => {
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
    },
    signal,
  );
  return new Map(checks.map(({ name, body }) => [name, body]));
}
module.exports = { verify };
