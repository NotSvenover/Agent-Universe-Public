// Only rebase the exact UI fragments we shipped. Never overwrite a preview edit.
function mergeRoster(edit, current) {
  const block = current.text.match(
    /^\/\/ Begin live agents\r?\n[\s\S]*?^    \/\/ End live agents\r?\n/m,
  )?.[0];
  if (!block) return false;
  const changes = [
    [
      "function missionPanel(j) {\n  let m = timing(j, Date.now());\n  return (\n    '<div class=\"clockbox\" id=\"missionTime\"><small>Missie · ' +\n    esc(j.state) +\n    ' &nbsp; / &nbsp; ' +\n    m.done +\n    ' van ' +\n    j.team.length +\n    ' agents klaar</small><div class=\"track\">' +\n",
      null,
    ],
    ["(a.why ? '<small>' + esc(a.model)", "(a.model ? '<small>' + esc(a.model)"],
    [
      "    '<h3>AGENT ' +",
      "    (Array.isArray(j.council?.workers) ? '<h3>Hoofdtaak ' : '<h3>AGENT ') +",
    ],
  ];
  changes[0][1] = block;
  let base = current.text,
    text = edit.text;
  for (const [before, after] of changes) {
    if (base.split(after).length !== 2 || text.split(before).length !== 2) return false;
    base = base.replace(after, () => before);
    text = text.replace(before, () => after);
  }
  if (require('node:crypto').createHash('sha256').update(base).digest('hex') !== edit.hash)
    return false;
  edit.text = text;
  edit.hash = current.hash;
  return true;
}
// An older preview can inherit the new meter only if removing that insertion
// restores the exact original file and its meter is untouched in the preview.
function mergeMeter(edit, current) {
  if (!current || edit.name !== 'ui/app/app.js') return false;
  if (mergeRoster(edit, current)) return true;
  const added = current.text.match(
    /^  \/\/ Begin item progress\r?\n[\s\S]*?^  \/\/ End item progress\r?\n/m,
  )?.[0];
  if (!added) return false;
  const base = current.text.replace(added, '');
  const hash = require('node:crypto').createHash('sha256').update(base).digest('hex');
  if (hash !== edit.hash) return false;
  const block = (text) => text.match(/^function updateMeter\(j\) \{[\s\S]*?^}\r?\n/m)?.[0];
  const old = block(base),
    fresh = block(current.text);
  if (!old || !fresh || block(edit.text) !== old || !fresh.includes(added)) return false;
  edit.text = edit.text.replace(old, () => fresh);
  edit.hash = current.hash;
  return true;
}
module.exports = { mergeMeter };
