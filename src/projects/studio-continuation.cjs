// An incomplete command is never replayed. A second proposal must be for
// missing objects and is subject to the same per-turn checks as a normal edit.
// Keep the original payload and its short excerpt local to the active turn.
function describe({ line, key, source, added }) {
  return [
    'AssistantCommand, regel ' + line + ': het object voor .' + key + ' ontbreekt.',
    'Fragment van de afgebroken opdracht (regelnummers links)',
    source,
    'Nieuwe paden sinds de fout. Hergebruik deze exact zoals aangetroffen.',
    added.length
      ? added.join('\n')
      : 'Geen nieuwe paden zichtbaar. Eigenschappen kunnen al veranderd zijn.',
    'Voeg alleen ontbrekende objecten toe. Gebruik execute_luau met FindFirstChild, IsA en Instance.new of multi_edit voor één nieuw script.',
  ].join('\n');
}

function normalized(code) {
  return code.replace(/--[^\n]*/g, '').replace(/[\s;]+/g, '');
}

function checkAction({ entries, commands }, name, args) {
  if (name === 'multi_edit') {
    const path = args.file_path.replace(/^game\./, '');
    if (
      !/^(?:ServerScriptService|ReplicatedStorage|ReplicatedFirst|StarterGui|ServerStorage|StarterPlayer|Workspace)(?:\.[\w -]+)+$/.test(
        path,
      ) ||
      args.edits.length !== 1 ||
      args.edits[0].old_string !== '' ||
      entries.some((line) => line.startsWith(path + ' ['))
    ) {
      throw Error(
        'Herstel met multi_edit kan alleen één ontbrekend script op een nieuw pad maken.',
      );
    }
    return;
  }
  if (name !== 'execute_luau')
    throw Error('Geef bij herstel een gerichte Luau-aanvulling of een nieuw script.');
  const code = args.code;
  const compact = normalized(code);
  if (!compact || commands.some((old) => compact === normalized(old)))
    throw Error('De afgebroken opdracht mag niet herhaald worden.');
  if (
    /(?:\b(?:Destroy|ClearAllChildren|Remove|RemoveItem|AddItem|DestroyImmediate|BreakJoints)\b|\bParent\s*=\s*nil\b)/i.test(
      code,
    )
  )
    throw Error(
      'Bij foutherstel mogen geen bestaande objecten worden verwijderd. Hergebruik de gevonden paden.',
    );
  if (
    !/:\s*FindFirstChild\s*\(/.test(code) ||
    !/:\s*IsA\s*\(/.test(code) ||
    !/\bInstance\s*\.\s*new\s*\(/.test(code)
  )
    throw Error(
      'Controleer bestaande paden met FindFirstChild en IsA. Maak alleen ontbrekende objecten met Instance.new.',
    );
}
function checkResult(recovery, project) {
  const added = require('./studio-tree.cjs').delta(
    { entries: recovery.entries, complete: true },
    project,
  );
  if (!added?.length)
    throw Error(
      'Een vervolg is verstuurd, maar nieuwe unieke objecten zijn niet bevestigd. Geen nieuwe poging.',
    );
  if (recovery.path && !added.includes(recovery.path))
    throw Error('Het nieuwe script is niet teruggevonden op het gevraagde pad.');
}
module.exports = { describe, checkAction, checkResult };
