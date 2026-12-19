// An unscoped Studio tree often returns just a page of engine services.
// Query the independent game roots, then interleave them so small prompts
// keep useful paths even when one map has many thousands of descendants.
const { privateText } = require('./project-files.cjs');
const roots = [
  'ReplicatedStorage',
  'ServerScriptService',
  'StarterPlayer',
  'Workspace',
  'StarterGui',
  'ServerStorage',
  'ReplicatedFirst',
];
function decode(raw, root) {
  const clean = String(raw || '').trim();
  if (!clean || privateText(clean)) return;
  let rows;
  try {
    rows = JSON.parse(
      clean.replace(/^Note: Output limited to \d+ nodes \(results truncated\)\s*/i, ''),
    );
  } catch {
    return;
  }
  if (!Array.isArray(rows) || !rows.length) return;
  const branch = new Map();
  let depthLimit = false;
  for (const row of rows) {
    const path = row?.fullPath;
    if (
      typeof path !== 'string' ||
      path.length > 320 ||
      /[\r\n\x00]/.test(path) ||
      !/^[_A-Za-z0-9 ]+$/.test(row.className || '')
    )
      return;
    if (path === root) continue;
    if (!path.startsWith(root + '.')) return;
    if (path.split('.').length > 8) depthLimit = true;
    const label = path + ' [' + row.className + ']';
    branch.set(label, (branch.get(label) || 0) + 1);
  }
  return {
    entries: [...branch].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    truncated: depthLimit || !clean.startsWith('[') || rows.length >= 120,
  };
}
async function inspect(read) {
  const rows = [],
    missing = [],
    truncated = [];
  for (const root of roots) {
    const value = decode(await read({ path: root, max_depth: 8, head_limit: 120 }), root);
    if (!value) {
      missing.push(root);
      continue;
    }
    if (value.truncated) truncated.push(root);
    const group = value.entries.map(([id, n]) => id + (n > 1 ? ' ×' + n : ''));
    // Keep roots ahead of their children.
    group.sort((a, b) => a.split('.').length - b.split('.').length);
    rows.push(group);
  }
  if (missing.length === roots.length) return;
  const lines = [];
  for (let n = 0; n < Math.max(0, ...rows.map((group) => group.length)); n++)
    for (const group of rows) if (group[n]) lines.push(group[n]);
  const tags = [];
  if (missing.length) tags.push('Niet gelezen: ' + missing.join(', '));
  if (truncated.length) tags.push('Gedeeltelijk: ' + truncated.join(', '));
  const body = ['Spelobjecten', ...tags, ...lines].join('\n');
  return {
    text: body.slice(0, 7700) + (body.length > 7700 ? '\n[…]' : ''),
    entries: lines,
    completeRoots: roots.filter((root) => !missing.includes(root) && !truncated.includes(root)),
    complete: !missing.length && !truncated.length,
  };
}
function delta(before, after) {
  if (!before?.complete || !after?.complete) return;
  const existing = new Set(before.entries);
  const result = new Set(after.entries);
  // Missing objects or changing multiplicities are ambiguous. A continued
  // command must not recreate or overwrite them automatically.
  if (before.entries.some((l) => !result.has(l))) return;
  const added = after.entries.filter((l) => !existing.has(l));
  if (added.length > 40 || added.some((l) => / ×\d+$/.test(l))) return;
  const paths = new Set(before.entries.map((line) => line.split(' [')[0]));
  for (const entry of added) {
    const path = entry.split(' [')[0];
    if (paths.has(path)) return;
    paths.add(path);
  }
  return added;
}
module.exports = { inspect, delta, decode };
