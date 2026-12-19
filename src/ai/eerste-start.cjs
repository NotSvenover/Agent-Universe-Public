const fs = require('node:fs');
const path = require('node:path');
const google = require('./google-models.cjs');
const providerNames = ['codex', 'gemini', 'pilot', 'claude'];
const claudeNames = ['haiku', 'sonnet', 'opus', 'fable'];

function clean(data) {
  function list(input, choices) {
    if (!Array.isArray(input) || input.some((name) => !choices.includes(name)))
      throw Error('Ongeldige modelkeuze.');
    return [...new Set(input)];
  }
  if (!['nu', 'later'].includes(data?.local)) throw Error('Kies Nu downloaden of Later.');
  return {
    providers: list(data.providers, providerNames),
    allowed: list(data.allowed, claudeNames),
    local: data.local,
  };
}

function create({ dir, setup, counters, refresh, downloads, client, existing = () => false }) {
  const file = path.join(dir, 'eerste-start.json');
  let settings = {
    providers: ['codex', 'gemini', 'pilot'],
    allowed: [...claudeNames],
    local: null,
  };
  if (fs.existsSync(file)) {
    try {
      settings = clean(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch {
      settings.providers = [];
    }
  }
  const models = downloads || require('./model-downloads.cjs').create({ refresh });
  const claude =
    client || require('./claude-code.cjs').create({ options: () => settings, counters });
  const selected = (type) => settings.providers.includes(type);
  let requests = 0;
  function status() {
    return {
      settings,
      first: !settings.local,
      existing: !settings.local && existing(),
      setup: setup.status(),
      downloads: models.status(),
      installed: claude.installed(),
    };
  }
  function begin() {
    if (!setup.status().extras) {
      if (setup.status().busy) throw Error('Rond de koppeling af en klik op Opnieuw proberen.');
      setup.start('install-extras');
    }
    models.start();
  }
  function save(items) {
    const next = clean(items);
    if (next.providers.includes('claude') && !next.allowed.length)
      throw Error('Kies minstens één Claude-model of zet Claude uit.');
    if (next.local === 'nu' && !setup.status().extras && setup.status().busy)
      throw Error('Wacht op de lopende installatie of kies Later.');
    fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2), { mode: 0o600 });
    fs.renameSync(file + '.tmp', file);
    settings = next;
    claude.invalidate();
    refresh();
    if (next.local === 'nu') begin();
    return status();
  }
  function permit(model) {
    if (/fable/i.test(model)) throw Error('Vraag voor Fable eerst toestemming in AI instellen.');
    const id = model.startsWith('gpt-')
      ? 'codex'
      : model.startsWith('GitHub Copilot')
        ? 'pilot'
        : google.variants.has(model)
          ? 'gemini'
          : model.startsWith('Claude')
            ? 'claude'
            : null;
    if (id && !selected(id)) throw Error('Deze AI is uitgeschakeld in AI instellen.');
  }
  async function filter(inventory) {
    const extra = await claude.family();
    const families = inventory.families.map((f) => {
      if (providerNames.includes(f.id) && !selected(f.id))
        return {
          ...f,
          enabled: false,
          models: [],
          status: 'Uitgeschakeld',
          detail: 'Open AI instellen',
        };
      return { ...f, models: f.models.filter((m) => !/fable/i.test(m)) };
    });
    if (extra) families.push(extra);
    const active = families
      .filter((f) => f.enabled)
      .flatMap((f) => f.models.filter((m) => !f.paused?.includes(m)));
    return { ...inventory, families, models: [...new Set(active)] };
  }
  async function action({ key, items, task, id, approved, model }) {
    switch (key) {
      case 'status':
        return status();
      case 'save':
        return save(items);
      case 'download':
        begin();
        return status();
      case 'stop':
        models.cancel();
        return status();
      case 'claude-scan':
        return claude.scan(true);
      case 'claude-login':
      case 'claude-install':
        return claude.setup(key.slice(7));
      case 'voorstel':
        return claude.prepare(model, task);
      case 'besluit':
        requests++;
        try {
          return await claude.decide(id, approved);
        } finally {
          requests--;
        }
      default:
        throw Error('Onbekende instelactie.');
    }
  }
  return {
    action,
    filter,
    permit,
    selected,
    claude,
    busy: () => requests > 0 || models.status().busy || claude.busy(),
  };
}
module.exports = { clean, create };
