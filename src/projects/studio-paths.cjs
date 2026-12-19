// File-like names from a model are hints, not authority to redirect a write.
// Ask it for the exact Studio path of a unique instance, with matching intent.
const { readSource } = require('../ai/studio-repair.cjs');
const script = / \[(Script|LocalScript|ModuleScript)\](?: ×\d+)?$/;
const hasRoot = (path) =>
  /^(?:ServerScriptService|ReplicatedStorage|ReplicatedFirst|StarterGui|ServerStorage|StarterPlayer|Workspace)\./.test(
    path,
  );
const strip = (path) => path.replace(/^game\./, '');
function validate(path, project, edits) {
  const clean = strip(String(path || ''));
  const all = project?.entries || [];
  const hits = all.filter((line) => line.startsWith(clean + ' ['));
  const found = hits.length === 1 && script.test(hits[0]) && !/ ×\d+$/.test(hits[0]);
  if (
    /[/\\\r\n\0]|^\s|\s$|^\w+:|\.\.|^\.|\.$/.test(clean) ||
    (!found && /\.(?:lua|luau)$/i.test(clean))
  ) {
    const hint = clean
      .replace(/[/\\]/g, '.')
      .replace(/^game\./, '')
      .replace(/(?:\.(?:server|client))?\.luau?$/i, '');
    const choices = all.filter((line) => script.test(line) && line.startsWith(hint + ' ['));
    throw Error(
      'Gebruik het exacte Studio-objectpad met punten, zonder schuine strepen of bestandsextensie. ' +
        (choices.length === 1
          ? 'Gevonden script: ' + hint + '.'
          : 'Voorbeeld: game.ServerScriptService.MyScript.'),
    );
  }
  if (!project || !hasRoot(clean)) return;
  const complete = project.complete || project.completeRoots?.includes(clean.split('.')[0]);
  if (hits.length && !found)
    throw Error('Dit pad wijst niet naar een uniek script. Zoek het volledige pad in Studio.');
  const segments = clean.split('.');
  for (let n = 2; n < segments.length; n++) {
    const parent = segments.slice(0, n).join('.');
    const matches = all.filter((s) => s.startsWith(parent + ' ['));
    if (matches.length > 1 || matches.some((s) => / ×\d+$/.test(s)))
      throw Error('Meerdere objecten hebben hetzelfde bovenliggende pad. Gebruik een uniek pad.');
    if (edits && complete && !matches.length)
      throw Error('De bovenliggende map bestaat niet. Lees het pad opnieuw uit de spelstructuur.');
  }
  if (edits && edits[0].old_string === '') {
    if (found)
      throw Error(
        'Dit script bestaat al. Lees het met script_read en wijzig de exacte bestaande tekst, zonder className.',
      );
    if (!complete)
      throw Error(
        'Bij een gedeeltelijke projectlijst is een nieuw script niet veilig vast te stellen. Controleer het doel in Studio voordat je iets toevoegt.',
      );
  } else if (complete && !found) {
    throw Error(
      'Dit script staat niet in de spelstructuur. Gebruik een bestaand pad of maak een ontbrekend script met className en een lege old_string.',
    );
  }
}
function edited(source, edits) {
  let next = source;
  for (const { old_string: from, new_string: to, replace_all } of edits) {
    if (from === '') {
      if (next !== '') throw Error('Gebruik een lege old_string alleen voor een nieuw script.');
      next = to;
      continue;
    }
    const parts = next.split(from);
    if (parts.length < 2 || (parts.length > 2 && replace_all !== true))
      throw Error(
        'De oude tekst ontbreekt of komt meermaals voor. Lees het script en kies een uniek, exact fragment zonder regelnummers.',
      );
    next = parts.join(to);
  }
  if (next === source) throw Error('Het voorstel laat het script ongewijzigd.');
  return next.replace(/\r\n/g, '\n');
}
async function preview(args, read) {
  const before = args.edits[0].old_string === '' ? '' : readSource(await read(args.file_path));
  return { before, after: edited(before, args.edits) };
}
module.exports = { validate, edited, preview };
