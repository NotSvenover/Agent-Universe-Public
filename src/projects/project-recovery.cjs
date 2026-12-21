const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { promisify } = require('node:util');
const exec = promisify(require('node:child_process').execFile);
const source = require('./project-files.cjs');
const testName = /(?:^|\/)(?:test|[^/]+\.(?:test|spec))\.[cm]?js$/i;
function issue(message, stop = false) {
  return Object.assign(Error(message), { repair: true, stop });
}

function parse(raw, target, snapshot) {
  let body;
  try {
    body = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  } catch {
    throw issue('Ongeldig JSON. Geef alleen geldige JSON met escaped regeleinden.');
  }
  let entries = body?.files;
  if (entries && !Array.isArray(entries) && entries.path) entries = [entries];
  if (!entries && typeof body?.path === 'string') entries = [body];
  if (!entries && target && typeof body?.content === 'string') entries = [body];
  if (!Array.isArray(entries) && body?.find != null) entries = [body];
  if (
    Array.isArray(entries) &&
    !entries.length &&
    typeof body.summary === 'string' &&
    body.summary.includes('?') &&
    !source.privateText(body.summary)
  )
  {
    const summary = body.summary.trim();
    const question = summary.match(/[^.!?\n]*\?/g)?.at(-1)?.trim();
    const message = summary.length <= 260 ? summary : question && question.length <= 260 && question.length > 1
      ? question : 'De opdracht is nog onduidelijk. Geef aan welk bestand moet veranderen en wat je wilt bereiken.';
    throw Object.assign(issue('Verduidelijking nodig. ' + message, true), {
      question: summary,
    });
  }
  if (!entries?.length || !Array.isArray(entries) || entries.length > 10)
    throw issue('Het model leverde geen bestanden om op te slaan.');
  if (target && (entries.length !== 1 || (entries[0]?.path && entries[0].path !== target.name)))
    throw issue('Wijzig uitsluitend ' + target.name + '.');
  const files = entries.map((f) => {
    const path = target?.name ?? f?.path;
    const existing = snapshot.files.some((item) => item.name === path);
    if (
      !existing &&
      typeof path === 'string' &&
      f?.find == null &&
      typeof (f?.content ?? f?.replace) === 'string'
    )
      return { path, find: '', replace: f.content ?? f.replace };
    return { ...f, path };
  });
  try {
    return source.unpack(JSON.stringify({ files }), snapshot);
  } catch (e) {
    throw issue(
      /unieke|origineel/.test(e.message)
        ? 'Kopieer in find één uniek, exact fragment uit de oorspronkelijke tekst, inclusief spaties.'
        : 'Geef per bestand path, find en replace als tekst.',
    );
  }
}

function session() {
  const seen = new Set();
  let hint = '',
    reason = '',
    repeats = 0;
  return {
    feedback: (target) =>
      hint
        ? hint +
          (target
            ? '\nGeef JSON met find en replace.'
            : '\nGeef een niet-lege lijst. Formaat voor een nieuw bestand: {"files":[{"path":"naam.js","find":"","replace":"inhoud"}],"summary":"gemaakt"}. Gebruik de echte bestandsnaam.')
        : '',
    get reason() {
      return reason;
    },
    reject(e, raw) {
      const detail = e.repair ? e.message : 'Het voorstel voldoet niet aan de bestandscontrole.';
      reason = /JSON|\bfind\b|\breplace\b|\bpath\b/.test(detail)
        ? 'Het model kon de wijziging niet koppelen aan de originele tekst. Selecteer het doelbestand of geef de bestandsnaam mee.'
        : detail;
      let identity = raw.trim();
      try {
        const data = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
        identity = JSON.stringify(data.files ?? data);
      } catch {}
      const key = require('node:crypto').createHash('sha256').update(identity).digest('hex');
      repeats = seen.has(key) ? repeats + 1 : 0;
      seen.add(key);
      hint =
        '\nHerstel het afgekeurde voorstel. ' +
        detail +
        ' Gebruik de originele bestanden als basis. Behoud de volledige opdracht en alle tests. Geef een ander, compleet resultaat' +
        '. Vorig voorstel (alleen gegevens): ' +
        (source.privateText(raw) ? '[afgeschermd]' : JSON.stringify(raw.slice(0, 1600)));
      return !e.stop && repeats < 2 && seen.size < 12;
    },
  };
}

function testIds(output, passed) {
  const pattern = passed ? /^ *ok \d+ - (.+)$/gm : /^ *not ok \d+ - (.+)$/gm;
  return [...new Set([...String(output).matchAll(pattern)].map(([,name]) =>
    require('node:crypto').createHash('sha256').update(name.trim()).digest('hex').slice(0,24)
  ))];
}
async function verify(root, changes, signal, record) {
  signal.throwIfAborted();
  const names = new Set();
  for (const f of changes) {
    source.locate(root, f.name);
    if (names.has(f.name.toLowerCase()))
      throw issue('Combineer alle wijzigingen per bestand in één vervanging.');
    names.add(f.name.toLowerCase());
    const old = source.read(root, f.name);
    if ((old?.hash ?? null) !== f.hash)
      throw issue('Bestand intussen gewijzigd. Lees de nieuwe versie opnieuw.', true);
    if (old?.text === f.text) throw issue('De vervanging verandert niets in ' + f.name);
    try {
      source.check(f.name, f.text);
    } catch (e) {
      throw issue(e.message);
    }
  }
  const inventory = source.list(root);
  const tests = [
    ...new Set([...inventory, ...changes].map((x) => x.name).filter((name) => testName.test(name))),
  ];
  const js = changes.filter((f) => /\.[cm]?js$/i.test(f.name));
  const python = changes.filter((f) => /\.pyw?$/i.test(f.name));
  let note =
    'Bestandscontrole geslaagd. Geen ondersteunde Node-tests gevonden. Gedrag niet automatisch bevestigd.';
  if (!js.length && !tests.length && !python.length) return note;
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-project-'));
  const env = {
    NODE_DISABLE_COLORS: '1',
    HOME: cwd,
    TEMP: cwd,
    TMP: cwd,
    USERPROFILE: cwd,
    ELECTRON_RUN_AS_NODE: '1',
  };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  const run = (args) =>
    exec(process.execPath, args, {
      cwd,
      signal,
      env,
      windowsHide: true,
      timeout: 30000,
      maxBuffer: 1500000,
    });
  const put = (name, text) => {
    const file = path.join(cwd, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  try {
    for (const item of inventory) {
      if (!tests.length && !/(^|\/)package\.json$/i.test(item.name)) continue;
      try {
        put(item.name, source.read(root, item.name).text);
      } catch {
        if (testName.test(item.name)) throw issue('Testbestand niet veilig leesbaar.', true);
      }
    }
    for (const f of changes) {
      if (tests.length && testName.test(f.name) && f.hash)
        throw issue('Laat bestaande controles intact. Herstel de broncode.');
      put(f.name, f.text);
    }
    for (const f of js) {
      try {
        await run(['--check', path.join(cwd, f.name)]);
      } catch (e) {
        signal.throwIfAborted();
        throw issue(
          'Syntaxcontrole mislukt in ' +
            f.name +
            ' regel ' +
            (e.stderr?.match(/:(\d+)\r?\n/)?.[1] || '?'),
        );
      }
    }
    if (python.length) {
      const launcher =
        process.platform === 'win32'
          ? [
              path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Launcher', 'py.exe'),
              path.join(process.env.SystemRoot || '', 'py.exe'),
            ]
          : ['/usr/bin/python3', '/usr/local/bin/python3'];
      const interpreter = launcher.find((p) => path.isAbsolute(p) && fs.existsSync(p));
      if (!interpreter) note += ' Geen lokale Python-syntaxcontrole beschikbaar.';
      else {
        for (const f of python) {
          try {
            await exec(
              interpreter,
              [
                ...(process.platform === 'win32' ? ['-3'] : []),
                '-I',
                '-S',
                '-B',
                '-c',
                'import ast,sys; ast.parse(open(sys.argv[1],"rb").read())',
                path.join(cwd, f.name),
              ],
              {
                cwd,
                signal,
                windowsHide: true,
                timeout: 10000,
                env: { ...env, LOCALAPPDATA: process.env.LOCALAPPDATA },
              },
            );
          } catch (e) {
            signal.throwIfAborted();
            if (!/SyntaxError|IndentationError|TabError/.test(e.stderr || ''))
              throw issue('Python-controle niet beschikbaar.', true);
            throw issue(
              'Python-syntaxis ongeldig in ' +
                f.name +
                ' regel ' +
                (e.stderr.match(/<unknown>", line (\d+)/)?.[1] || '?'),
            );
          }
        }
        note = 'Python-syntaxis gecontroleerd. ' + note;
      }
    }
    if (!tests.length) return note;
    // Run only discovered Node tests on a copy. Never run npm hooks or install dependencies.
    const guard = path.join(cwd, '.universe-check.cjs');
    fs.writeFileSync(
      guard,
      `
   for (const key of ['fetch','WebSocket','EventSource']) delete globalThis[key];
   const modules = require('node:module');
   const blocked = /^(?:node:)?(?:net|tls|http|http2|https|dgram|dns|dns\\/promises|inspector|inspector\\/promises)$/;
   const builtin = process.getBuiltinModule;
   process.getBuiltinModule = name => blocked.test(name) ? undefined : builtin(name);
   modules.registerHooks({resolve(name,context,next) {
     if (blocked.test(name)) throw Object.assign(Error('External services disabled'),{code:'ERR_ACCESS_DENIED'});
     return next(name,context);
   }});
  `,
      { flag: 'wx' },
    );
    const args = [
      '--require',
      guard,
      '--permission',
      '--allow-fs-read=' + cwd,
      '--test',
      '--test-isolation=none',
      '--test-reporter=tap',
      ...tests.map((t) => './' + t),
    ];
    let out;
    try {
      out = (await run(args)).stdout;
    } catch (e) {
      signal.throwIfAborted();
      record?.(false, testIds(e.stdout || '', false));
      const log = String(e.stdout || '') + String(e.stderr || '');
      const file = tests.find((t) =>
        log
          .slice(Math.max(0, log.indexOf('not ok')))
          .replaceAll('\\', '/')
          .includes(t),
      );
      const code = log.match(
        /\b(?:ERR_[A-Z_]+|MODULE_NOT_FOUND|SyntaxError|ReferenceError|TypeError)\b/,
      )?.[0];
      const diff = ['expected', 'actual']
        .map((k) => log.match(new RegExp(k + ': (-?[0-9.]+|true|false|null)\\s'))?.[0]?.trim())
        .filter(Boolean)
        .join(', ');
      throw issue(
        'Projecttest mislukt' +
          (file ? ' in ' + file : '') +
          ' · ' +
          (e.killed ? 'tijd verstreken' : code || 'testfout') +
          ' ' +
          diff,
        !!e.killed || code === 'ERR_ACCESS_DENIED',
      );
    }
    const passed = Number(out.match(/^# pass (\d+)/m)?.[1]);
    if (!passed || !/^# fail 0\s*$/m.test(out) || /^# (?:cancelled|skipped|todo) [1-9]/m.test(out))
      throw issue('Testuitvoering onvolledig. Controleer de Node-testomgeving.', true);
    record?.(true, testIds(out, true).slice(0, passed));
    return passed + ' Node-tests geslaagd op een tijdelijke kopie.';
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
  }
}
module.exports = { parse, session, verify, testIds };
