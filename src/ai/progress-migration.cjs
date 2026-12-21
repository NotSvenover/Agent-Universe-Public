// An older preview can inherit the new meter only if removing that insertion
// restores the exact original file and its meter is untouched in the preview.
function mergeMeter(edit, current) {
  if (!current || edit.name !== 'ui/app/app.js') return false;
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
