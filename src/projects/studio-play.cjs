const { setTimeout: delay } = require('node:timers/promises');
const { privateText } = require('./project-files.cjs');

const playTools = ['get_studio_state', 'start_stop_play', 'execute_luau', 'get_console_output'];
function stateOf(value) {
  const text = String(value || '');
  const mode =
    /Current Studio Mode:\s*([\w -]+)/i.exec(text)?.[1]?.trim() ||
    /"mode"\s*:\s*"([\w -]+)"/i.exec(text)?.[1];
  const models = /Available DataModels:\s*([^\n\r]+)/i.exec(text)?.[1] || text;
  return { edit: /^Edit$/i.test(mode), client: /\bClient\b/i.test(models), mode };
}

function newErrors(before, after, scope = []) {
  // Never send the full output log, user chat or unrelated warnings to the team.
  const signature = (s) => s.replace(/^\s*(?:\d{2}:\d\d:\d\d[.,]\d+|\[[^\]]+\])\s*/, '').trim();
  const older = new Map();
  for (const entry of String(before).split(/\r?\n/)) {
    older.set(entry, (older.get(entry) || 0) + 1);
  }
  // Suppress only occurrences already present, never a new repeat in this run.
  const fresh = (line) => {
    const count = older.get(line) || 0;
    if (!count) return true;
    older.set(line, count - 1);
    return false;
  };
  const names = scope.map((name) => name.split('.').at(-1).toLowerCase());
  return [
    ...new Set(
      String(after)
        .split(/\r?\n/)
        .filter(fresh)
        .map(signature)
        .filter(
          (line) =>
            line &&
            !privateText(line) &&
            /(?:script error|error:|runtime error|syntax error|stack begin|attempt to |is not a valid member|expected .+ got|invalid argument|infinite yield possible|:\d+:\s+\S+)/i.test(
              line,
            ) &&
            (!names.length ||
              names.some((name) => line.toLowerCase().includes(name)) ||
              /\b(?:StarterPlayerScripts|ServerScriptService|ReplicatedStorage|PlayerScripts|StarterGui)\b/i.test(
                line,
              )),
        )
        .map((line) => line.slice(0, 240)),
    ),
  ].slice(0, 5);
}

// The parent owns the Studio lock throughout the run. Only the exact window
// that this run moved out of Edit can be stopped, including on cancellation.
async function play({ call, phase, signal, program, scope = [], wait = delay, tries = 35 }) {
  const state = async () => stateOf(await call('get_studio_state', {}));
  const initial = await state();
  if (!initial.edit || initial.client)
    throw Error('Studio staat niet in Edit. Een bestaande Play-sessie blijft ongemoeid.');
  const baseline = await call('get_console_output', {});
  signal.throwIfAborted();
  phase('Play starten');
  const check = await state();
  if (!check.edit || check.client) throw Error('Er is al een Play-sessie gestart.');
  signal.throwIfAborted();
  let owned = false;
  try {
    await call('start_stop_play', { is_start: true }, signal);
    owned = true;
    phase('Wachten op de speler');
    let ready = false;
    for (let i = 0; i < tries; i++) {
      await wait(600, undefined, { signal });
      const current = await state();
      if (current.client && !current.edit) {
        ready = true;
        break;
      }
    }
    if (!ready) throw Error('Play heeft geen testspeler beschikbaar gemaakt.');
    signal.throwIfAborted();
    phase('Spelgedrag controleren');
    const output = await call('execute_luau', { code: program, datamodel_type: 'Client' }, signal);
    signal.throwIfAborted();
    const log = await call('get_console_output', {});
    return { output, errors: newErrors(baseline, log, scope) };
  } finally {
    if (owned) {
      phase('Terug naar Edit');
      // Stop is cleanup and must still run after the job signal was cancelled.
      let current = await state();
      if (!current.edit || current.client) {
        await call('start_stop_play', { is_start: false });
        for (let i = 0; i < tries; i++) {
          current = await state();
          if (current.edit && !current.client) break;
          await wait(450);
        }
      }
      if (!current.edit || current.client)
        throw Error('De Play-test is gestopt, maar Edit is nog niet bevestigd.');
    }
  }
}

module.exports = { play, playTools, stateOf, newErrors };
