// Every scope belongs to one turn and one pinned place. Paths stay in memory.
// Never infer that every script in an existing game belongs to a new build.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { readSource } = require('../ai/studio-repair.cjs');
const testing =
  /^(?:(?:graag|even|kun je|kan je|wil je|please|can you|could you)[, ]+)*(?:test|playtest|speeltest|voer (?:een |de )?(?:play-?test|speeltest)|run (?:a |the )?playtest)\b/i;
const skip =
  /\b(?:niet testen|zonder (?:een )?(?:tests?|play|speeltest|play-?test)|geen (?:play|speeltest|play-?test|test)|(?:do not|don.t|never) (?:test|run|start)|no (?:tests?|play|playtest))\b/i;
const repair =
  /\b(?:repareer|repareren|verbeter\w*|herstel\w*|fix\w*|repair\w*|los\b.*\bop|corrigeer\w*|oplossen|verbeteren)\b/i;
const noRepair =
  /\b(?:niet (?:herstellen|repareren|verbeteren)|zonder reparaties?|geen (?:reparatie|herstel)|alleen (?:een )?(?:controle|test)|test only|do not fix)\b/i;
const strip = (s) => String(s || '').replace(/^game\./, '');
const scriptsIn = (info) => {
  // For zero matches Studio can return a plain-text sentinel instead of [].
  // Timeouts, truncated lists and unknown responses cannot prove an empty scope.
  if (
    typeof info === 'string' &&
    info.trim() === "No instances found matching type 'LuaSourceContainer'"
  )
    return [];
  let list;
  try {
    list = JSON.parse(info);
  } catch {}
  if (!Array.isArray(list))
    throw Error('Studio gaf geen betrouwbare lijst van scripts. Niets hersteld.');
  return list
    .filter((item) => ['Script', 'LocalScript', 'ModuleScript'].includes(item?.className))
    .map((item) => strip(item.fullPath));
};
function create({
  task,
  policy,
  explicit,
  enabled,
  request,
  dir,
  raw,
  guard,
  canTest,
  run,
  record,
}) {
  const requested = !!explicit || testing.test(task.trim());
  if (explicit && (!testing.test(task.trim()) || !enabled || skip.test(task)))
    throw Error('Een spelproef vereist een directe testopdracht met Testen en herstellen aan.');
  if (!enabled || skip.test(task)) return;
  const allowChanges = !policy.single && !noRepair.test(task) && (!requested || repair.test(task));
  let initial,
    scope,
    backedUp = false;
  const selected = new Set();
  const read = async (file) =>
    readSource(await raw('script_read', { target_file: file, should_read_entire_file: true }));
  const list = async () =>
    scriptsIn(
      await raw('search_game_tree', {
        instance_type: 'LuaSourceContainer',
        head_limit: 100,
        max_depth: 8,
      }),
    );
  function check() {
    guard();
    if (!canTest())
      throw Error('Testen en herstellen is uitgeschakeld of de koppeling is gewijzigd.');
  }
  async function track(name, args) {
    if (name === 'multi_edit') selected.add(strip(args.file_path));
    if (
      name === 'execute_luau' &&
      /(?:\.Source\s*=|UpdateSourceAsync\s*\(|\[["']Source["']\]\s*=)/.test(args.code)
    ) {
      check();
      if (!initial) initial = await list();
      for (const file of initial) {
        const key = file.split('.').at(-1);
        if (key && args.code.includes(key) && task.includes(key)) selected.add(file);
      }
    }
  }
  async function load() {
    check();
    const available = await list();
    if (!scope) {
      if (explicit) scope = [...explicit.paths];
      else if (requested) {
        const named = available.filter((file) =>
          task.toLowerCase().includes(file.split('.').at(-1).toLowerCase()),
        );
        scope = named.length ? named : available;
      } else {
        if (initial) {
          for (const file of available) if (!initial.includes(file)) selected.add(file);
        }
        scope = [...selected];
      }
      if (scope.length > 6)
        throw Error('Meer dan zes scripts gevonden. Noem de scripts die je wilt testen.');
      if (scope.length) scope = request({ paths: scope, checks: [] }).paths;
    }
    const result = [];
    for (const file of scope) {
      if (available.filter((f) => f === file).length !== 1)
        throw Error(
          'Een te testen script ontbreekt of het pad is dubbel. Geen nieuw bestand gemaakt.',
        );
      result.push({ path: file, text: await read(file) });
    }
    return result;
  }
  const same = async (scripts) => {
    const actual = await load();
    if (
      actual.length !== scripts.length ||
      actual.some((s, i) => s.path !== scripts[i].path || s.text !== scripts[i].text)
    )
      throw Error('De scripts zijn intussen veranderd. Ik overschrijf geen ander werk.');
  };
  function backup(scripts) {
    if (!dir || backedUp) return;
    const dest = path.join(dir, 'studio-backups');
    fs.mkdirSync(dest, { recursive: true });
    fs.writeFileSync(
      path.join(dest, Date.now() + '-' + randomUUID() + '.json'),
      JSON.stringify(scripts),
      { flag: 'wx', mode: 0o600 },
    );
    backedUp = true;
  }
  return {
    requested,
    allowChanges,
    checks: explicit?.checks,
    track,
    load,
    same,
    needed: () => !!requested || !!selected.size || !!initial,
    async run(program, phase) {
      check();
      const result = await run(program, scope, phase);
      check();
      return result;
    },
    record(checks) {
      // Keep only the generated positioning diagnostic, never raw Studio logs.
      record(
        checks.map(({ name, pass, detail, positionCheck }) => ({
          name,
          pass,
          ...(positionCheck ? { detail } : {}),
        })),
      );
    },
    async prepare(scripts, patches) {
      check();
      if (
        !allowChanges ||
        !scope ||
        !patches.length ||
        patches.some((p) => !scope.includes(p.path))
      )
        throw Error('Deze reparatie valt buiten de geteste scripts.');
      await same(scripts);
      check();
      backup(scripts);
    },
    async verify(file, expected) {
      check();
      if (!scope?.includes(file) || (await read(file)) !== expected)
        throw Error('Studio bevestigt niet de volledige bewerking. Ik herhaal deze stap niet.');
    },
  };
}
module.exports = { create, scriptsIn };
