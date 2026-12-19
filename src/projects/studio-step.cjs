// An opt-in applies to operations in the current place, not to the account,
// purchases, the operating system, publishing, or switching Studio windows.
const { build } = require('./roblox.cjs');
const { privateText } = require('./project-files.cjs');
const operations = new Set(['build_parts', 'execute_luau', 'multi_edit', 'start_stop_play']);
const allowed = (name) => operations.has(name);
const external =
  /\b(?:loadstring|HttpGet|HttpPost|RequestAsync|GetObjects|InsertService|SavePlaceAsync|PublishAsync|OpenCloudService|TeleportService|MarketplaceService|PromptPurchase|HttpPostAsync|PostAsync)\b|\brequire\s*\(\s*[\d"']|(?:workspace|game(?:\.workspace)?)\s*:\s*(?:ClearAllChildren|Destroy)\s*\(/i;

function identity(name, args) {
  function stable(value) {
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === 'object')
      return Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((k) => [k, stable(value[k])]),
      );
    return value;
  }
  // Serialize the effective recipe instead of arbitrary unused fields.
  return JSON.stringify(
    name === 'build_parts' ? ['execute_luau', build(args.parts)] : [name, stable(args)],
  );
}

function validate(name, args, task, policy = {}) {
  const installation =
    policy.single &&
    /\b(?:speelba\w*|playable)\b/i.test(task) &&
    /\b(?:scripts?|luau)\b/i.test(task);
  if (installation && (name === 'build_parts' || name === 'start_stop_play'))
    throw Error('De volledige wijziging moet ook de gevraagde speelbare scripts bevatten.');
  if (!allowed(name))
    throw Error('Deze actie valt buiten het bewerken van de gekoppelde Studio-wereld.');
  if (name === 'build_parts') {
    build(args.parts);
    return;
  }
  if (name === 'start_stop_play') {
    if (
      typeof args.is_start !== 'boolean' ||
      !/\b(?:playtest|speeltest|test (?:de |het )?(?:game|spel)|start play|stop play|start (?:de )?speelsessie|stop (?:de )?speelsessie)\b/i.test(
        task,
      )
    )
      throw Error('Er is geen speelsessie aangevraagd.');
    return;
  }
  let code = args.code;
  if (name === 'multi_edit') {
    if (
      typeof args.file_path !== 'string' ||
      !args.file_path.trim() ||
      !Array.isArray(args.edits) ||
      !args.edits.length ||
      args.edits.some(
        (e) =>
          typeof e?.old_string !== 'string' ||
          typeof e?.new_string !== 'string' ||
          e.old_string === e.new_string,
      )
    )
      throw Error('Geef het exacte scriptpad en concrete tekstwijzigingen.');
    if (
      !args.edits[0].old_string &&
      !['Script', 'LocalScript', 'ModuleScript'].includes(args.className)
    )
      throw Error('Geef bij een nieuw script className op.');
    code = args.edits.map((e) => e.new_string).join('\n');
  }
  if (typeof code !== 'string' || !code.trim()) throw Error('Geen uitvoerbare code ontvangen.');
  if (
    name === 'execute_luau' &&
    installation &&
    !/(?:\.Source\s*=|UpdateSourceAsync\s*\(|\[["']Source["']\]\s*=)/.test(code)
  )
    throw Error('De volledige wijziging moet de gamescripts ook in de wereld installeren.');
  if (name === 'execute_luau' && installation && !/\breturn\b/.test(code))
    throw Error('Geef na de installatie de gemaakte objecten en controles terug met return.');
  if (
    name === 'execute_luau' &&
    /^(?:return\b|(?:print|warn)\s*\()/i.test(code.trim()) &&
    /^(?:bouw|maak|plaats|voeg|pas|create|build|add|fix)\b/i.test(task.trim()) &&
    !/Instance\.new|:Clone\(|:Destroy\(|:SetAttribute\(/.test(code)
  )
    throw Error('Geen uitvoerbare wijziging. Alleen tekst tonen past de wereld niet aan.');
  if (external.test(code))
    throw Error(
      'Beperk de wijziging tot deze game. Laat externe acties en het leegmaken van de wereld weg.',
    );
  if (privateText(code)) throw Error('De actie bevat mogelijk inloggegevens.');
}

function safeOutput(value, max = 2000) {
  const text = String(value || '').trim();
  return privateText(text) ? '' : text.slice(0, max);
}

function label(name, args) {
  if (name === 'build_parts')
    return args.parts.length === 1
      ? '1 onderdeel geplaatst'
      : args.parts.length + ' onderdelen geplaatst';
  if (name === 'multi_edit') return 'Script bewerkt · ' + safeOutput(args.file_path, 140);
  if (name === 'start_stop_play')
    return args.is_start ? 'Speelsessie gestart' : 'Speelsessie gestopt';
  return name + ' uitgevoerd';
}

module.exports = { allowed, validate, identity, safeOutput, label };
