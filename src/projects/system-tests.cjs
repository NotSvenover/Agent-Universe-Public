const fs = require('node:fs');
const path = require('node:path');
function valid(name) {
  return typeof name === 'string' && /^(?!self-\d+-\d+\.test\.cjs$)[\w.-]+\.test\.cjs$/.test(name);
}
function dependencies(body) {
  const joined = [
    ...body.matchAll(
      /\b(?:join|resolve)\(\s*(?:__dirname|process\.cwd\(\))\s*,((?:\s*['\x22][\w./-]+['\x22]\s*,?)+)\)/g,
    ),
  ].map((m) =>
    path.posix
      .join(...[...m[1].matchAll(/['\x22]([\w./-]+)['\x22]/g)].map((x) => x[1]))
      .replace(/^\.\.\//, ''),
  );
  return [
    ...new Set(
      [...body.matchAll(/['"](?:\.\.\/)?((?:src|ui)\/[\w./-]+)['"]/g)]
        .map((m) => m[1])
        .concat(joined.filter((x) => /^(src|ui)\//.test(x))),
    ),
  ];
}
function failures(cwd, stdout, files) {
  const result = new Map();
  const report = stdout.split('failing tests:').at(-1);
  for (const part of report.split(/^test at /m).slice(1)) {
    const ref = part.match(/^tests[\\/]([\w.-]+\.test\.cjs):(\d+):\d+/);
    if (!ref || !valid(ref[1]) || !files.includes('tests/' + ref[1]) || result.has(ref[1]))
      continue;
    const file = ref[1];
    const frame = part
      .split(/\r?\n/)
      .find((l) => l.trim().startsWith('at ') && l.includes(file + ':'));
    const line =
      frame
        ?.split(file + ':')
        .at(-1)
        .match(/^\d+/)?.[0] || ref[2];
    const body = fs.readFileSync(path.join(cwd, 'tests', file), 'utf8');
    result.set(file, {
      file,
      system: true,
      paths: dependencies(body),
      message: 'Assertion line ' + line + '\n' + part.replaceAll(cwd, '[test]').slice(0, 540),
    });
  }
  return [...result.values()];
}
module.exports = { valid, dependencies, failures };
