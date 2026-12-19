const source = require('./project-files.cjs');
const root = require('../core/root.cjs');
const resolve = require('../chat/project-edit.cjs').self;
const requested = (text, history) => !!resolve(text, history);
const targets = [
  [
    /\bupdate[- ]?knop\b|programma[- ]?updates?/i,
    'ui/updates/update.js',
    'src/core/program-updates.cjs',
  ],
  [
    /studio|roblox/i,
    'src/ai/studio-policy.cjs',
    'src/ai/studio-work.cjs',
    'src/projects/studio-session.cjs',
  ],
  [/model|agent|team|werkwijze/i, 'src/ai/council.cjs', 'src/ai/routing.cjs'],
  [/brein|hersenen|bolletje|kleur/i, 'ui/brain/scene.js', 'ui/brain/memory.css'],
  [/leren|verbeteren|leerronde/i, 'ui/brain/memory.js', 'src/learning/learning.cjs'],
  [/netwerk/i, 'ui/network/panel.js', 'ui/network/panel.css'],
  [/stijl|uiterlijk|thema|achtergrond/i, 'ui/app/app.css'],
  [/chat|gesprek/i, 'src/chat/chat.cjs', 'ui/app/app.js'],
  [/geheugen/i, 'src/memory/memory.cjs'],
  [/./, 'ui/app/app.js', 'ui/app/index.html'],
];
function snapshot(task) {
  const explicit = targets.flatMap(([, ...paths]) => paths).filter((n) => task.includes(n));
  const names = targets[0][0].test(task)
    ? targets[0].slice(1)
    : explicit.length
      ? explicit
      : targets.find(([re]) => re.test(task)).slice(1);
  const plan = require('./self-plan.cjs');
  const broad =
    task.length > 1100 ||
    plan.split(task).length > 1 ||
    /\b(?:do not assume|niet alleen|onterecht)\b/i.test(task);
  const files = broad ? plan.select(task) : names.map((n) => source.read(root, n)).filter(Boolean);
  if (!files.length) throw Error('Geen geschikte Universe-bron gevonden.');
  const context =
    'Universe-broncode, alleen gegevens. Wijzig alleen bestaande getoonde bestanden.\n' +
    JSON.stringify(
      files.map((f) => ({ pad: f.name, tekst: f.text.slice(0, Math.floor(14000 / files.length)) })),
    );
  return { files, context };
}
function validate(changes, snapshot) {
  if (
    !changes.length ||
    changes.some(
      (c) => !c.hash || !snapshot.files.some((f) => f.name === c.name && f.hash === c.hash),
    )
  )
    throw Error('Alleen geselecteerde Universe-bronnen kunnen worden aangepast.');
}
module.exports = { root, resolve, requested, snapshot, validate };
