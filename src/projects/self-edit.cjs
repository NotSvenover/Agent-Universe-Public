const source = require('./project-files.cjs');
const root = require('../core/root.cjs');
function requested(text) {
  text = text.trim();
  return (
    /^\/universe\s+\S/i.test(text) ||
    (!/\b(niet|nooit|geen|via universe|clipverse)\b/i.test(text) &&
      /^(?:(?:(?:kan|kun|wil)\s+je|ik wil dat je)\s+)?(?:verbeter|verander|update|fix|optimaliseer|maak|pas|herstel|voeg)\b.{0,75}\b(?:jezelf|universe)\b/i.test(
        text,
      ))
  );
}
const targets = [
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
  const names = explicit.length ? explicit : targets.find(([re]) => re.test(task)).slice(1);
  const files = names.map((n) => source.read(root, n)).filter(Boolean);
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
module.exports = { root, requested, snapshot, validate };
