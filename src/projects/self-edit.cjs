const source = require('./project-files.cjs');
const root = require('../core/root.cjs');
const path = require('node:path');
const route = require('../chat/project-edit.cjs').self;
const resolve = Object.assign((text, history) => route(text,history,true),{self: (text,history)=>route(text,history,true)});
function resolveFor(turn,text,history=[]) {
  if(turn.studio)return '';
  if(turn.standalone)return resolve(text,history);
  if(/^\/universe\s+/i.test(text.trim()) || /^(?:(?:kan|kun|wil|zou) je |ik wil dat je )?(?:verbeter|verander|update|fix|optimaliseer|maak|pas|herstel|voeg|repareer|wijzig)\s+(?:agent )?universe\b/i.test(text.trim()) || /\bvan (?:agent )?universe\b/i.test(text))return resolve(text,[]);
  const prev=history[0];
  if(!turn.rootId||prev?.rootId!==turn.rootId||prev.studio||!prev.selfEdit||prev.state!=='Fout'||!prev.selfTask)return '';
  return resolve(text,[{standalone:true,selfEdit:true,task:prev.selfTask,selfTask:prev.selfTask,state:'Fout'}]);
}
function writable(base,name) {
  const fs=require('node:fs');
  if(typeof source.apply!=='function'||!source.read(base,name))throw Error('Geen bewerkbare Universe-bron.');
  const file=path.join(base,name);
  fs.accessSync(file,fs.constants.R_OK|fs.constants.W_OK);
  fs.accessSync(path.dirname(file),fs.constants.W_OK);
}
const requested = (text, history) => !!resolve.self(text, history);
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
function discoverDependencies(selected, inventory) {
  const files = new Map(inventory);
  for (const file of selected) files.set(file.name, file);
  const discovered = new Map();
  const extensions = ['.cjs', '.js', '.mjs'];
  const imports = /(?:\brequire\s*\(\s*|\bfrom\s*|\bimport\s*(?:\(\s*)?)['"](\.{1,2}\/[^'"]+)['"]/g;
  function dependencies(file) {
    const found = [];
    imports.lastIndex = 0;
    let match;
    while ((match = imports.exec(file.text))) {
      const base = path.posix.normalize(path.posix.join(path.posix.dirname(file.name), match[1]));
      const candidates = [base, ...extensions.map((ext) => base + ext), ...extensions.map((ext) => base + '/index' + ext)];
      const dependency = candidates.map((name) => files.get(name)).find(Boolean);
      if (dependency && !found.includes(dependency)) found.push(dependency);
    }
    return found;
  }
  function include(roots) {
    const pending = roots.slice();
    while (pending.length) {
      const file = pending.shift();
      if (discovered.has(file.name)) continue;
      discovered.set(file.name, file);
      pending.push(...dependencies(file));
    }
  }
  include(selected);
  const selectedNames = new Set(discovered.keys());
  const importers = [...files.values()].filter(
    (file) => !discovered.has(file.name) && dependencies(file).some((dependency) => selectedNames.has(dependency.name)),
  );
  include(importers);
  return [...discovered.values()];
}
function snapshot(task) {
  const plan = require('./self-plan.cjs');
  const inventory = plan.inventory();
  const selected = plan.select(task, inventory);
  const preferred = task.length <= 50 && plan.split(task).length === 1
    ? targets.find(([re]) => re.test(task))?.slice(1) || []
    : [];
  const candidates = new Map();
  for (const file of [...preferred.map((name) => inventory.get(name)), ...selected]) {
    if (file && typeof file.name === 'string' && typeof file.text === 'string') candidates.set(file.name, file);
  }
  const files = targets[0][0].test(task) && plan.split(task).length === 1 ? targets[0].slice(1).map(n=>inventory.get(n)).filter(Boolean) : /do not assume|niet alleen|onterecht/i.test(task) ? selected : discoverDependencies([...candidates.values()].slice(0, 10), inventory);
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
function applyAuthorized(options,snapshot,access,approved){
  if(access!=='always'&&!(access==='ask'&&approved))throw Error('Bestandstoegang veranderd.');
  validate(options.files,snapshot);
  for(const file of options.files)writable(options.root,file.name);
  return source.apply(options);
}
module.exports = { applyAuthorized,resolveFor, writable, root, resolve, requested, snapshot, validate, discoverDependencies };
