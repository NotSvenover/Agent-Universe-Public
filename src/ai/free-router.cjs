// Optional, explicitly connected OpenRouter account. Never call a priced alias or
// a free trial. Constrain the actual routed request as well as the model catalog.
const fs = require('node:fs'),
  path = require('node:path');
const api = 'https://openrouter.ai/api/v1/',
  prefix = 'OpenRouter · ';
const pattern = /^[a-z0-9][a-z0-9-]{0,40}\/[a-z0-9][a-z0-9._-]{0,65}:free$/i;
const zero = (n) =>
  (typeof n === 'number' || (typeof n === 'string' && n.trim() !== '')) && Number(n) === 0;
const isGrok = (id) => /^x-ai\/grok[-.0-9]/i.test(id);
const idFor = (m) =>
  typeof m === 'string' && m.startsWith(prefix) && pattern.test(m.slice(prefix.length))
    ? m.slice(prefix.length)
    : null;
function shortlist(list) {
  return [
    ...new Set(
      list
        .filter(
          (m) =>
            pattern.test(m?.id) &&
            m.architecture?.input_modalities?.includes('text') &&
            m.architecture?.output_modalities?.includes('text') &&
            !/toolcall|embedding|moderation|guard|rerank|transcribe/i.test(m.id) &&
            zero(m.pricing?.prompt) &&
            zero(m.pricing?.completion) &&
            Object.values(m.pricing).every(zero),
        )
        .map((m) => m.id),
    ),
  ].sort((a, b) => Number(isGrok(b)) - Number(isGrok(a)) || a.localeCompare(b));
}
function create(dir, vault, counters, request = fetch) {
  let key = '',
    cache = null,
    until = 0,
    pending = null,
    ready = false,
    blocked = 0;
  const log = path.join(dir, 'free-router-usage.json');
  const attempts = [];
  try {
    const values = JSON.parse(fs.readFileSync(log));
    attempts.push(...values.filter(Number.isFinite).slice(-50));
  } catch (e) {
    if (e.code !== 'ENOENT') blocked = Date.now() + 86400000;
  }
  try {
    key = vault.read('openrouter');
  } catch {}
  function usage(now = Date.now()) {
    // A rolling day is deliberately conservative, even around the vendor's daily reset.
    while (attempts.length && attempts[0] <= now - 86400000) attempts.shift();
    const day = attempts.length,
      minute = attempts.filter((t) => t > now - 60000).length;
    return {
      day,
      minute,
      dayLimit: 50,
      minuteLimit: 20,
      limited: blocked > now || day >= 50 || minute >= 20,
    };
  }
  async function catalog(force = false) {
    if (pending) return pending;
    if (!force && cache && Date.now() < until) return cache;
    pending = (async () => {
      const r = await request(api + 'models', {
        redirect: 'error',
        signal: AbortSignal.timeout(9000),
      });
      if (!r.ok) throw Error('De gratis modellenlijst is niet bereikbaar.');
      const models = shortlist((await r.json()).data);
      cache = models;
      until = Date.now() + 180000;
      return models;
    })().finally(() => (pending = null));
    return pending;
  }
  async function validate(value) {
    if (typeof value !== 'string' || !/^sk-or-[a-zA-Z0-9_-]{20,220}$/.test(value))
      throw Error('Controleer je OpenRouter-sleutel.');
    const r = await request(api + 'key', {
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + value },
      signal: AbortSignal.timeout(9000),
    });
    if (!r.ok) throw Error('OpenRouter kon de sleutel niet bevestigen. HTTP ' + r.status);
    if (!(await r.json())?.data) throw Error('OpenRouter kon de sleutel niet bevestigen.');
  }
  async function configure(value, accepted) {
    if (value !== '') {
      if (accepted !== true) throw Error('Bevestig eerst de koppeling met OpenRouter.');
      await validate(value);
      if (!(await catalog(true)).length) throw Error('Geen gratis tekstmodellen gevonden.');
    }
    vault.write('openrouter', value);
    key = value;
    ready = !!key;
    return !!key;
  }
  async function status(lookup = false) {
    const u = usage();
    const base = { connected: !!key, usage: u, models: [] };
    if (!key && !lookup) return { ...base, status: 'Niet gekoppeld' };
    try {
      if (key && !ready) {
        await validate(key);
        ready = true;
      }
      const ids = await catalog(lookup),
        access = !!key && ready;
      return {
        ...base,
        available: ids.length,
        grok: ids.some(isGrok),
        models: access ? ids.map((m) => prefix + m) : [],
        status: !access
          ? 'Niet gekoppeld'
          : u.limited
            ? 'Limiet bereikt'
            : !ids.length
              ? 'Geen gratis modellen'
              : 'Gekoppeld',
      };
    } catch {
      return { ...base, status: 'Koppeling controleren' };
    }
  }
  async function generate(name, input, signal) {
    const id = idFor(name);
    if (!id || !key || !ready || !(await catalog()).includes(id) || !key || !ready)
      throw Error('Geen gratis OpenRouter-model beschikbaar.');
    signal.throwIfAborted();
    if (usage().limited) throw Error('OpenRouter HTTP 429');
    attempts.push(Date.now());
    fs.writeFileSync(log + '.tmp', JSON.stringify(attempts), { mode: 0o600 });
    fs.renameSync(log + '.tmp', log);
    const r = await request(api + 'chat/completions', {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: id,
        messages: [{ role: 'user', content: input }],
        provider: { data_collection: 'deny', max_price: { prompt: 0, completion: 0, request: 0 } },
        stream: false,
      }),
    });
    if (!r.ok) {
      if (r.status === 429) blocked = Date.now() + 60000;
      if ([401, 402, 403].includes(r.status)) ready = false;
      throw Error('OpenRouter HTTP ' + r.status);
    }
    const answer = await r.json();
    if (answer.usage?.cost != null && !zero(answer.usage.cost)) {
      blocked = Date.now() + 86400000;
      throw Error('OpenRouter meldde onverwachte kosten. Dienst gepauzeerd.');
    }
    counters.tokens(name, answer.usage?.total_tokens);
    const text = answer.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) throw Error('Geen antwoord van OpenRouter.');
    return text.trim();
  }
  return { status, configure, generate, usage };
}
module.exports = { prefix, idFor, shortlist, create };
