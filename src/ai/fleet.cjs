const APP_ROOT = require('../core/root.cjs');
const fs = require('node:fs'),
  path = require('node:path');
const { spawn } = require('node:child_process'),
  lines = require('node:readline');
const local = require('./local-ai.cjs'),
  measure = require('../usage/measure.cjs');
const googleModels = require('./google-models.cjs'),
  { variants } = googleModels;
const codex = (name) => typeof name === 'string' && name.startsWith('gpt-');
const pilot = 'GitHub Copilot',
  pilotOptions = require('./copilot-models.cjs');
const defaults = { mode: 'all', access: 'always', excluded: [], interview: 'auto' };
function createPreferences(dir) {
  const file = path.join(dir, 'team-settings.json');
  let config = {};
  if (fs.existsSync(file)) {
    try {
      config = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!config || typeof config !== 'object' || Array.isArray(config)) throw Error();
    } catch {
      config = { default: { mode: 'offline', access: 'ask', interview: 'auto' } };
    }
  }
  const read = (id) => ({
    ...defaults,
    ...config.default,
    ...(id && id !== 'default' ? config[id] : {}),
  });
  function set(id, changes) {
    if (
      !changes ||
      typeof changes !== 'object' ||
      !id ||
      (id !== 'default' && !/^[a-f0-9-]{36}$/.test(id))
    )
      throw Error('Kies een project.');
    const next = { ...config },
      value = { ...config[id] };
    for (const [key, v] of Object.entries(changes)) {
      if (
        (key === 'eco' && ['auto', 'on', 'off'].includes(v)) ||
        (key === 'mode' && ['all', 'auto', 'one', 'offline'].includes(v)) ||
        (key === 'access' && ['always', 'ask', 'read'].includes(v)) ||
        (['studioAuto', 'studioChecks'].includes(key) &&
          id === 'default' &&
          typeof v === 'boolean') ||
        (key === 'interview' && ['auto', 'always'].includes(v))
      )
        value[key] = v;
      else if (
        key === 'model' &&
        typeof v === 'string' &&
        v.length > 0 &&
        v.length <= 120 &&
        !/[\x00-\x1f<>]/.test(v)
      )
        value.model = v;
      else if (
        key === 'excluded' &&
        Array.isArray(v) &&
        v.length < 100 &&
        v.every((m) => typeof m === 'string' && m.length < 120)
      )
        value[key] = [...new Set(v)];
      else if (key === 'inherit' && v === true && id !== 'default') delete next[id];
      else throw Error('Onbekende teaminstelling.');
    }
    if (!changes.inherit) next[id] = value;
    fs.writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 });
    fs.renameSync(file + '.tmp', file);
    config = next;
    return read(id);
  }
  return {
    read,
    set,
    all: () => ({
      default: read(),
      ...Object.fromEntries(Object.keys(config).map((k) => [k, read(k)])),
    }),
  };
}
function listCodex() {
  return new Promise((resolve) => {
    const cli = require('../core/desktop.cjs').runtime();
    if (!cli) return resolve(null);
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !k.startsWith('CODEX_')),
    );
    const c = spawn(cli.file, [...cli.args, 'app-server'], { env, windowsHide: true });
    const timer = setTimeout(() => finish(null), 9000);
    let done = false;
    function finish(data) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      c.stdin.end();
      resolve(data);
    }
    c.on('error', () => finish(null));
    c.on('close', () => finish(null));
    c.stderr.resume();
    c.stdin.on('error', () => finish(null));
    function send(id, method, params) {
      if (!done) c.stdin.write(JSON.stringify({ id, method, params }) + '\n');
    }
    lines.createInterface({ input: c.stdout }).on('line', (line) => {
      try {
        const msg = JSON.parse(line);
        if (msg.id === 1) {
          send(undefined, 'initialized');
          send(2, 'model/list', { limit: 100 });
        }
        if (msg.id === 2)
          finish(
            msg.result?.data
              ?.filter((m) => !m.hidden)
              .map((m) => m.model || m.id)
              .filter(codex) || null,
          );
      } catch {}
    });
    send(1, 'initialize', { clientInfo: { name: 'universe', version: '4.0' } });
  });
}
function localModels() {
  return Object.keys(local.files).filter((m) => {
    if (!local.ready(m)) return false;
    let fd;
    try {
      if (!fs.existsSync(path.join(APP_ROOT, 'providers/node_modules/node-llama-cpp/package.json')))
        return false;
      fd = fs.openSync(path.join(APP_ROOT, 'providers/models', local.files[m] + '.gguf'), 'r');
      const header = Buffer.alloc(4);
      fs.readSync(fd, header, 0, 4, 0);
      return header.toString() === 'GGUF' && fs.fstatSync(fd).size > 1000000;
    } catch {
      return false;
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
    }
  });
}
async function google(key) {
  if (!key) return { status: 'Sleutel ontbreekt', models: [] };
  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=400',
      { headers: { 'x-goog-api-key': key }, redirect: 'error', signal: AbortSignal.timeout(7500) },
    );
    if (!res.ok)
      return {
        status: [400, 401, 403].includes(res.status)
          ? 'Controleer sleutel'
          : res.status === 429
            ? 'Limiet bereikt'
            : 'Google onbereikbaar',
        models: [],
      };
    const entries = (await res.json()).models || [];
    const models = googleModels.available(entries);
    const offered = entries
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''));
    return { models, offered, status: models.length ? 'Gekoppeld' : 'Geen ondersteund model' };
  } catch {
    return { status: 'Google onbereikbaar', models: [] };
  }
}
async function ollama() {
  try {
    const result = await (
      await fetch('http://127.0.0.1:11434/api/tags', {
        redirect: 'error',
        signal: AbortSignal.timeout(1300),
      })
    ).json();
    return result.models
      .filter(
        (m) =>
          m.size > 1000000 &&
          !m.remote_model &&
          !m.remote_host &&
          !/cloud|embed/i.test(m.name) &&
          /^[\w.:\-\/]{1,90}$/.test(m.name),
      )
      .map((m) => 'Ollama · ' + m.name);
  } catch {
    return [];
  }
}
function describe({
  available,
  quota,
  gemini,
  copilot,
  offline,
  extras,
  catalog,
  googleUsage = [],
  free,
}) {
  const families = [];
  function group(id, title, status, detail, models, enabled = true) {
    families.push({ id, title, status, detail, models, enabled: !!enabled && models.length > 0 });
  }
  const cx = catalog.filter((m) => codex(m) && available?.includes(m));
  const known = quota.windows?.length > 0;
  group(
    'codex',
    'Codex',
    !known
      ? 'Meting ontbreekt'
      : quota.dayOnly
        ? 'Dagbudget beschermd'
        : quota.hold
          ? 'Reserve actief'
          : !cx.length
            ? 'Modellen niet bereikbaar'
            : 'Gekoppeld',
    known ? quota.remaining + '% over · reserve ' + quota.reserve + '%' : 'Verbinding controleren',
    cx,
    known && !quota.hold,
  );
  const q = copilot?.chat;
  const hasCapacity = pilotOptions.capacity(q);
  const slots = pilotOptions.choices(copilot);
  group(
    'pilot',
    'Copilot',
    !q
      ? 'Aanmelding controleren'
      : !hasCapacity
        ? 'Aangemeld · limiet bereikt'
        : copilot.modelsUnavailable
          ? 'Aangemeld · modellen niet opgehaald'
          : !slots.length
            ? 'Aangemeld · geen gratis model'
            : 'Gekoppeld',
    !q
      ? 'Open Koppelingen'
      : q.isUnlimitedEntitlement
        ? 'Onbeperkt'
        : Number.isFinite(q.remainingPercentage)
          ? q.remainingPercentage + '% over'
          : 'Chat beschikbaar',
    slots,
    hasCapacity,
  );
  // Signing in and having quota to perform a request are separate states.
  const github = families.at(-1);
  github.linked = !!q;
  if (q && !hasCapacity) {
    const reset = Date.parse(q.resetDate);
    github.detail = 'Opnieuw aanmelden is niet nodig.' +
      (Number.isFinite(reset) ? ' Nieuw tegoed op ' + new Date(reset).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' }) + '.' : '');
  }
  const rest = googleUsage
    .filter((x) => x.reason && gemini.models.includes(x.model))
    .map((x) => x.model);
  const ready = gemini.models.length - rest.length;
  group(
    'gemini',
    'Google',
    gemini.models.length && !ready ? 'Tijdelijk gepauzeerd' : gemini.status,
    ready + ' van ' + gemini.models.length + ' modellen beschikbaar',
    gemini.models,
    ready > 0,
  );
  families.at(-1).paused = rest;
  if (free?.connected)
    group(
      'router',
      'OpenRouter',
      free.status,
      'Alleen gratis tekstmodellen',
      free.models,
      !free.usage?.limited,
    );
  group(
    'local',
    'Op deze pc',
    offline.length ? 'Geïnstalleerd' : 'Geen modellen',
    offline.length + ' GGUF-modellen · geen cloudtegoed',
    offline,
  );
  if (extras.length) group('ollama', 'Ollama', 'Geïnstalleerd', 'Lokale modellen', extras);
  return {
    families,
    free,
    models: families
      .filter((f) => f.enabled)
      .flatMap((f) => f.models.filter((m) => !f.paused?.includes(m))),
    quota,
    copilot: q
      ? {
          left: q.remainingPercentage,
          used: q.usedRequests,
          max: q.entitlementRequests,
          reset: q.resetDate,
          unlimited: q.isUnlimitedEntitlement,
        }
      : null,
    at: Date.now(),
  };
}
function create({
  catalog,
  meter,
  key,
  dir,
  counters,
  router,
  selected = () => true,
  filter = (data) => data,
}) {
  const prefs = createPreferences(dir);
  const cache = new Map();
  function invalidate() {
    cache.clear();
  }
  async function status(fresh = false, offlineOnly = false, j, withoutCodex = false) {
    if (offlineOnly)
      return {
        models: [...localModels(), ...(await ollama())],
        lanes: local.stats(),
        at: Date.now(),
      };
    let entry = cache.get(withoutCodex);
    if (!entry || Date.now() - entry.at > (fresh ? 3000 : 180000)) {
      const at = Date.now();
      const pending = Promise.all([
        withoutCodex || !selected('codex') ? [] : listCodex(),
        google(selected('gemini') ? key() : ''),
        selected('pilot') ? measure.copilot(fresh) : null,
        ollama(),
      ]).then(([available, gemini, copilot, extras]) => ({
        available,
        gemini,
        copilot,
        extras,
        at,
      }));
      entry = { at, pending };
      cache.set(withoutCodex, entry);
    }
    const quotaRequest = withoutCodex
      ? { windows: [], hold: true }
      : meter.check(fresh ? 1500 : 15000, j);
    const [values, quota, free] = await Promise.all([
      entry.pending,
      quotaRequest,
      router?.status(fresh),
    ]);
    return filter({
      discovered: {
        codex: values.available || [],
        gemini: values.gemini.offered || [],
        pilot: values.copilot?.models || [],
      },
      ...describe({
        ...values,
        quota,
        free,
        offline: localModels(),
        catalog,
        googleUsage: counters?.geminiUsage(),
      }),
      at: values.at,
      lanes: local.stats(),
    });
  }
  return { status, prefs, invalidate };
}
module.exports = {
  create,
  createPreferences,
  describe,
  localModels,
  variants,
  codex,
  pilot,
  listCodex,
};
