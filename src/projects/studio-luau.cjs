// Optional, local Luau syntax check. Compile only. Never run the game here.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { privateText } = require('./project-files.cjs');

// luau-lang/luau, release 0.751, Windows x64, luau-compile.exe.
const sha = '3cee501c9ce6f2f08253194de624521d42e14545a2dee9aac51eac05527a7da7';
function messages(output) {
  return String(output)
    .split(/\r?\n/)
    .flatMap((line) => {
      const m = /\((\d+),(\d+)\): (?:Syntax|Compile)Error: (.+)/.exec(line);
      return m && !privateText(m[3])
        ? ['line ' + m[1] + ', column ' + m[2] + ': ' + m[3].slice(0, 170)]
        : [];
    })
    .slice(0, 4);
}
function syntax(source) {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA || process.env.UNIVERSE_DATA)
    return null;
  const exe = path.join(
    process.env.LOCALAPPDATA,
    'AgentUniverse',
    'tools',
    'luau',
    '0.751',
    'luau-compile.exe',
  );
  if (!fs.existsSync(exe)) return null;
  const stat = fs.lstatSync(exe);
  if (
    !stat.isFile() ||
    stat.size > 12000000 ||
    createHash('sha256').update(fs.readFileSync(exe)).digest('hex') !== sha
  )
    throw Error(
      'De lokale Luau-compiler wijkt af van de verwachte versie. Geen reparatie uitgevoerd.',
    );
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-check-'));
  const file = path.join(folder, 'input.luau');
  try {
    fs.writeFileSync(file, source, { flag: 'wx', mode: 0o600 });
    const result = spawnSync(exe, ['--null', 'input.luau'], {
      encoding: 'utf8',
      timeout: 4500,
      windowsHide: true,
      cwd: folder,
      env: { SystemRoot: process.env.SystemRoot },
      maxBuffer: 180000,
    });
    if (result.error || result.signal) throw Error('Lokale Luau-controle onderbroken.');
    if (result.status === 0) return [];
    const errors = messages(result.stderr + '\n' + result.stdout);
    if (!errors.length) throw Error('De Luau-compiler gaf geen geldige controle terug.');
    return errors;
  } finally {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(folder);
  }
}

module.exports = { syntax, messages };
