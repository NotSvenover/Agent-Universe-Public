const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');

function findClaude() {
  return [
    path.join(os.homedir(), '.local/bin/claude.exe'),
    path.join(process.env.LOCALAPPDATA || os.homedir(), 'Microsoft/WinGet/Links/claude.exe'),
    path.join(process.env.ProgramFiles || 'C:/Program Files', 'WinGet/Links/claude.exe'),
  ].find((f) => fs.existsSync(f));
}

// Toon de werkelijke versies uit Claude Code. Gebruik nooit een zwevende alias.
function parse(rows) {
  const all = new Map();
  for (const r of rows || []) {
    const value = String(r.value || '').toLowerCase();
    if (!/^(?:claude-)?(?:haiku|sonnet|opus|fable)(?:-\d{1,2}-\d{1,2})?$/.test(value)) continue;
    const name = value.replace(/^claude-/, '').split('-')[0];
    const text = [value, r.displayName, r.description].join(' ');
    const match = new RegExp('\\b' + name + '[ -](\\d{1,2})[.-](\\d{1,2})(?![.\\d])', 'i').exec(
      text,
    );
    if (!match) continue;
    const id = 'claude-' + name + '-' + match[1] + '-' + match[2];
    const label =
      'Claude · ' + name[0].toUpperCase() + name.slice(1) + ' ' + match[1] + '.' + match[2];
    all.set(id, { id, label, name, once: name === 'fable' });
  }
  return [...all.values()];
}

const flags = [
  '--safe-mode',
  '-p',
  '--tools',
  '',
  '--disable-slash-commands',
  '--strict-mcp-config',
  '--no-session-persistence',
  '--setting-sources',
  '',
];
function run(file, args, input = '', signal, timeout = 14000) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) =>
        !/^(?:ANTHROPIC_|CLAUDE_|CLAUDECODE|CODEX_|OPENAI_|GEMINI_|GOOGLE_API_KEY|GITHUB_TOKEN|GH_TOKEN|NODE_OPTIONS)/i.test(
          k,
        ),
    ),
  );
  env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = '1';
  env.DISABLE_AUTOUPDATER = '1';
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, {
      cwd: os.tmpdir(),
      env,
      windowsHide: true,
      timeout,
      signal,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    let text = '';
    const fail = () =>
      reject(
        Error('Claude Code kon deze stap niet afronden. Controleer aanmelding, versie en tegoed.'),
      );
    child.once('error', fail);
    child.stdin.on('error', () => {});
    child.stdout.setEncoding('utf8').on('data', (s) => {
      text += s;
      if (text.length > 2000000) {
        child.kill();
        fail();
      }
    });
    child.once('close', (code) => (code === 0 ? resolve(text) : fail()));
    child.stdin.end(input);
  });
}

async function probe(file, execute = run) {
  let linked = false;
  try {
    const a = JSON.parse(await execute(file, ['auth', 'status', '--json']));
    linked = a.loggedIn === true && a.authMethod === 'claude.ai';
  } catch {}
  const request = {
    type: 'control_request',
    request_id: 'models',
    request: { subtype: 'initialize', hooks: {} },
  };
  const out = await execute(
    file,
    [...flags, '--verbose', '--input-format', 'stream-json', '--output-format', 'stream-json'],
    JSON.stringify(request) + '\n',
  );
  for (const line of out.split('\n')) {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    if (
      msg.type === 'control_response' &&
      msg.response?.request_id === 'models' &&
      msg.response.subtype === 'success'
    ) {
      const rows = msg.response.response?.models || [];
      return {
        linked,
        models: parse(rows),
        offered: rows.map((r) => String(r.displayName || r.value || '').slice(0, 75)),
      };
    }
  }
  throw Error('Werk Claude Code bij om modellen te lezen.');
}

function create({
  options,
  counters,
  detect = findClaude,
  inspect = probe,
  execute = run,
  now = Date.now,
}) {
  let cache,
    pending,
    approval,
    busy = false;
  const installed = () => !!detect();
  function invalidate() {
    cache = approval = null;
  }
  async function scan(fresh = false) {
    const file = detect();
    if (!file)
      return { installed: false, linked: false, models: [], status: 'Installeer Claude Code' };
    if (!fresh && cache && now() - cache.time < 120000) return cache;
    if (!pending)
      pending = inspect(file)
        .then((data) => {
          const status = !data.linked
            ? 'Aanmelden met Claude vereist'
            : data.models.length
              ? 'Aangemeld · toegang per model kan verschillen'
              : 'Geen versie herkend';
          return (cache = { ...data, time: now(), installed: true, status });
        })
        .catch(() => ({
          installed: true,
          linked: false,
          models: [],
          status: 'Controleer de versie van Claude Code',
        }))
        .finally(() => {
          pending = null;
        });
    return pending;
  }
  async function setup(action) {
    if (busy) throw Error('Claude is al bezig.');
    busy = true;
    try {
      if (action === 'install' && !installed() && process.env.LOCALAPPDATA) {
        const bin = path.join(process.env.LOCALAPPDATA, 'Microsoft/WindowsApps/winget.exe');
        await execute(
          bin,
          [
            'install',
            '--id',
            'Anthropic.ClaudeCode',
            '--exact',
            '--source',
            'winget',
            '--disable-interactivity',
          ],
          '',
          undefined,
          300000,
        );
      } else if (action === 'login' && installed()) {
        await execute(detect(), ['auth', 'login'], '', undefined, 300000);
      } else throw Error('Controleer de installatie van Claude Code.');
      invalidate();
      return await scan(true);
    } finally {
      busy = false;
    }
  }
  async function family() {
    if (!options().providers.includes('claude')) return null;
    const result = await scan();
    const models = result.linked
      ? result.models
          .filter((m) => !m.once && options().allowed.includes(m.name))
          .map((m) => m.label)
      : [];
    return {
      id: 'claude',
      title: 'Claude',
      status: result.status,
      detail: 'Claude Code · Fable alleen per opdracht',
      models,
      enabled: models.length > 0,
    };
  }
  async function pick(label, once) {
    const data = await scan();
    const opt = options();
    const m = data.models.find((row) => row.label === label && row.once === once);
    if (!m || !data.linked || !opt.providers.includes('claude') || !opt.allowed.includes(m.name))
      throw Error('Kies een gekoppeld Claude-model. Voor Fable is aparte toestemming nodig.');
    return m;
  }
  async function send(m, text, signal) {
    signal?.throwIfAborted();
    const settings = JSON.stringify({
      availableModels: [m.id],
      disableAllHooks: true,
      fallbackModel: [],
    });
    const args = [...flags, '--output-format', 'json', '--model', m.id, '--settings', settings];
    const out = await execute(detect(), args, text, signal, 150000);
    let result;
    try {
      result = JSON.parse(out);
    } catch {
      throw Error('Onleesbaar antwoord van Claude.');
    }
    if (result.is_error || !result.result?.trim())
      throw Error('Geen antwoord van dit Claude-model.');
    counters.tokens(
      m.label,
      (result.usage?.input_tokens || 0) + (result.usage?.output_tokens || 0),
    );
    return result.result;
  }
  async function generate(label, text, signal) {
    if (label === 'Claude') label = (await family())?.models[0];
    const m = await pick(label, false);
    return send(m, text, signal);
  }
  async function prepare(label, text) {
    if (typeof text !== 'string' || !text.trim() || text.length > 12000)
      throw Error('Geef één opdracht van maximaal 12.000 tekens.');
    const m = await pick(label, true);
    approval = { ticket: randomUUID(), label: m.label, text, expires: now() + 90000 };
    return { ...approval };
  }
  async function decide(ticket, approved) {
    const a = approval;
    if (!a || ticket !== a.ticket) throw Error('Geen openstaande aanvraag.');
    approval = null;
    if (approved !== true) return { cancelled: true };
    if (a.expires <= now()) throw Error('Vraag opnieuw toestemming.');
    const m = await pick(a.label, true);
    return counters.record(m.label, () => send(m, a.text, AbortSignal.timeout(150000)), {
      role: 'Assistent',
      task: 'Eenmalige Fable-opdracht',
    });
  }
  return {
    scan,
    setup,
    family,
    generate,
    prepare,
    decide,
    invalidate,
    busy: () => busy || !!pending,
    installed,
  };
}
module.exports = { create, parse, probe, findClaude };
