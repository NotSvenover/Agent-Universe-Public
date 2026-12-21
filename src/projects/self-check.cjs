// Candidate code lives outside the installation until the checks pass.
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { execFile } = require('node:child_process');
const source = require('./project-files.cjs');
const root = require('../core/root.cjs');
function stage(dir, id) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('Ongeldige opdracht.');
  const dest = path.join(dir, 'self-work', id);
  fs.mkdirSync(dest, { recursive: true });
  if (fs.lstatSync(dest).isSymbolicLink() || fs.lstatSync(path.dirname(dest)).isSymbolicLink())
    throw Error('Ongeldige testmap.');
  for (const item of [
    'src',
    'ui',
    'tests',
    'providers',
    'universe.cjs',
    'VERSIES.md',
    'Bijwerken.cmd',
    'package.json',
    'README.md',
    'Start Universe.cmd',
  ]) {
    const from = path.join(root, item);
    if (fs.existsSync(from))
      fs.cpSync(from, path.join(dest, item), {
        recursive: true,
        filter: (f) => {
          const name = path.basename(f);
          return (
            !fs.lstatSync(f).isSymbolicLink() &&
            !/^(?:node_modules|\.git|data|\.env.*|test-output)$/i.test(name) &&
            (fs.statSync(f).isDirectory() || /\.(?:m?js|cjs|b64|html|css|cmd|md|json)$/.test(name))
          );
        },
      });
  }
  return dest;
}
function patch(files, edits, shown) {
  if (!Array.isArray(edits) || edits.length > 16) throw Error('Invalid edits array');
  const groups = new Map();
  for (const entry of edits) {
    // Normalize only decimal line numbers. Range and visibility checks still apply.
    const line = (n) => (typeof n === 'string' && /^[1-9]\d{0,6}$/.test(n) ? Number(n) : n);
    const e = { ...entry, start: line(entry?.start), end: line(entry?.end) };
    const name = e.path;
    if (
      !files.has(name) ||
      !shown.has(name) ||
      typeof e.code !== 'string' ||
      !Number.isInteger(e.start) ||
      !Number.isInteger(e.end) ||
      e.end < e.start
    )
      throw Error('Use shown file paths and numeric 1-based inclusive ranges.');
    const lines = shown.get(name);
    for (let i = e.start; i <= e.end; i++)
      if (!lines.has(i)) throw Error('Read the requested lines before replacing.');
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(e);
  }
  return [...groups].map(([name, group]) => {
    const old = files.get(name),
      sep = old.text.includes('\r\n') ? '\r\n' : '\n',
      lines = old.text.split(/\r?\n/);
    let end = lines.length + 1;
    for (const e of group.sort((a, b) => b.start - a.start)) {
      if (e.end >= end || e.start < 1) throw Error('Overlapping line ranges');
      end = e.start;
      lines.splice(e.start - 1, e.end - e.start + 1, ...(e.code ? e.code.split(/\r?\n/) : []));
    }
    const text = lines.join(sep);
    if (text === old.text || !text.trim()) throw Error('No functional change supplied');
    try {
      source.check(name, text);
    } catch (e) {
      if (/syntaxis/.test(e.message)) {
        try {
          new (require('node:vm').Script)('(function(){\n' + text + '\n})', {
            filename: name,
            lineOffset: -1,
          });
        } catch (syntax) {
          throw Error(e.message + ' ' + syntax.stack.split('\n').slice(0, 5).join('\n'));
        }
      }
      throw e;
    }
    return { ...old, text };
  });
}
function diagnostic(stdout) {
  const report = stdout.split('failing tests:').at(-1);
  // Keep the failing assertion even when a large diff pushes the stack off screen.
  const frame = report.match(/standalone-check(?:-[a-f0-9-]+)?\.cjs:(\d+):\d+\)/);
  const detail = report
    .split(/\r?\n/)
    .filter((line) => !/^\s*at /.test(line))
    .join('\n');
  return (frame ? 'Assertion line ' + frame[1] + '\n' : '') + detail.slice(0, 1950);
}
const system = require('./system-tests.cjs');
// Recognize static paths relative to the staged root or tests/ directory.
// Never evaluate candidate expressions to resolve the path.
function readsInterface(cwd, probe) {
  if (!/\brequire\(\s*['"](?:node:)?fs['"]\s*\)/.test(probe)) return false;
  const roots = new Set(['process.cwd()']);
  for (const [, name] of probe.matchAll(
    /\bconst\s+(\w+)\s*=\s*path\.(?:resolve|join)\(\s*__dirname\s*,\s*['"]\.\.['"]\s*\)/g,
  ))
    roots.add(name);
  const names = [];
  for (const [, , name] of probe.matchAll(/\breadFileSync\s*\(\s*(['"])([^'"\r\n]+)\1\s*[,)]/g))
    names.push(name);
  for (const [, base, args] of probe.matchAll(
    /\breadFileSync\s*\(\s*path\.(?:join|resolve)\(\s*(\w+|process\.cwd\(\))((?:\s*,\s*['"][\w./-]+['"])+)\s*\)\s*[,)]/g,
  )) {
    const parts = Array.from(args.matchAll(/['"]([\w./-]+)['"]/g), (m) => m[1]);
    if (base === '__dirname') {
      if (parts[0] === '..') parts.shift();
      else if (parts[0]?.startsWith('../')) parts[0] = parts[0].slice(3);
      else continue;
    } else if (!roots.has(base)) continue;
    names.push(parts.join('/'));
  }
  for (const name of names) {
    if (!/^ui\/(?:[\w-]+\/)*[\w.-]+\.(?:html|css|js)$/.test(name)) continue;
    try {
      if (source.read(cwd, name)) return true;
    } catch {
      /* Missing, unreadable and linked files cannot establish coverage. */
    }
  }
  return false;
}
function probeIssue(cwd,probe) {
  if (/child_process|\bfetch\s*\(|node:(?:net|http|tls|dns|dgram)|\.skip\(|\.todo\(|process\.exit/.test(
          probe,
        )) return 'Remove prohibited shell, external services, skip, todo or exit calls.';
  if (!/\b(?:assert\.|assert\()/.test(probe)) return 'Use const assert=require("node:assert/strict") and a real assert.equal or assert.deepEqual call.';
  if ((!/\brequire\(\s*['"]\.\.\/(?:src|ui)\//.test(probe) && !readsInterface(cwd, probe))) return 'Import the actual module with a literal require("../src/...") from tests/ or read the existing UI file with fs.readFileSync("ui/app/index.html","utf8").';
  return '';
}
async function runTests(cwd, signal, probe, only) {
  signal.throwIfAborted();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-check-'));
  const env = {
    TEMP: tmp,
    TMP: tmp,
    USERPROFILE: tmp,
    HOME: tmp,
    LOCALAPPDATA: tmp,
    APPDATA: tmp,
    NODE_DISABLE_COLORS: '1',
  };
  for (const k of ['SystemRoot', 'PATH', 'ComSpec', 'WINDIR', 'PATHEXT'])
    if (process.env[k]) env[k] = process.env[k];
  if (process.platform === 'win32' && !probe) {
    const dirs = [
      process.env.ProgramFiles,
      process.env.ProgramW6432,
      process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'),
    ];
    const git = dirs
      .filter(Boolean)
      .map((d) => path.join(d, 'Git', 'cmd'))
      .find((d) => fs.existsSync(path.join(d, 'git.exe')));
    if (git) env.PATH = [env.PATH, git].filter(Boolean).join(path.delimiter);
  }
  let probePath;
  try {
    let verified = 0;
    const args = ['--test', '--test-reporter=spec'];
    // Leave capacity for the app and the server restart exercised by the handover tests.
    if (!probe) args.push('--test-concurrency=' + Math.min(3, require('node:os').availableParallelism()));
    if (only !== undefined) {
      if (probe || !Array.isArray(only) || !only.length) throw Error('Ongeldige systeemtest');
      for (const name of new Set(only)) {
        if (!system.valid(name) || !fs.lstatSync(path.join(cwd, 'tests', name)).isFile())
          throw Error('Ongeldige systeemtest');
        args.push('tests/' + name);
      }
    } else if (probe) {
      const issue = probeIssue(cwd,probe);
      if (issue) throw Error('Supply a real node:test assertion. '+issue);
      const file = 'tests/standalone-check-' + require('node:crypto').randomUUID() + '.cjs';
      fs.writeFileSync(path.join(cwd, file), probe, {flag:'wx'});
      probePath = path.join(cwd, file);
      args.unshift(
        '--permission',
        '--allow-fs-read=' + cwd,
        '--allow-fs-read=' + tmp,
        '--allow-fs-write=' + tmp,
        '--test-isolation=none',
      );
      args.push(file);
    } else {
      const suite = fs.readdirSync(path.join(cwd, 'tests')).filter((f) => f.endsWith('.test.cjs'));
      let extra = 0;
      const regressions = [];
      for (const f of suite) {
        const testFile = path.join(cwd, 'tests', f);
        if (fs.lstatSync(testFile).isSymbolicLink()) throw Error('Ongeldig testbestand');
        if (/^self-\d+-\d+\.test\.cjs$/.test(f)) {
          const test = fs.readFileSync(testFile, 'utf8');
          if (!test.trim()) throw Error('Lege gedragstest');
          try {
            extra += await runTests(cwd, signal, test);
          } catch (error) {
            signal.throwIfAborted();
            regressions.push({
              file: f,
              message: String(error.message).replaceAll(cwd, '[test]').slice(0, 600),
            });
          }
        } else args.push('tests/' + f);
      }
      if (regressions.length) {
        const error = new Error(
          regressions.length +
            ' gedragstests mislukt. ' +
            regressions[0].file +
            ' · ' +
            regressions[0].message,
        );
        error.regressions = regressions;
        throw error;
      }
      if (args.length === 2) throw Error('Geen projecttests gevonden.');
      verified = extra;
    }
    const out = await new Promise((resolve, reject) =>
      execFile(
        process.execPath,
        args,
        { cwd, signal, env, windowsHide: true, timeout: 120000, maxBuffer: 3000000 },
        (err, stdout, stderr) => {
          if (err) {
            const error = Error(
              (diagnostic(stdout) + ' ' + stderr.slice(0, 600)).trim() || 'Test run failed.',
            );
            if (!probe && !signal.aborted && !err.killed) {
              try {
                const failures = system.failures(cwd, stdout, args);
                if (failures.length) error.regressions = failures;
              } catch (e) {
                return reject(e);
              }
            }
            return reject(error);
          }
          resolve(stdout);
        },
      ),
    );
    const n = Number(out.match(/(?:^|\s)pass (\d+)/m)?.[1]);
    if (!n || !/\bfail 0\b/.test(out) || !/\bcancelled 0\b/.test(out))
      throw Error('No passing tests confirmed.');
    return n + verified;
  } finally {
    if (probePath) fs.rmSync(probePath, {force:true});
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
  }
}
module.exports = { probeIssue, stage, patch, runTests, diagnostic };
