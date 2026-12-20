const fs = require('node:fs'),
  path = require('node:path');
const { owner } = require('./knowledge-owner.cjs');
const { lead } = require('../ai/specialist-team.cjs');
const { fold } = require('./insights.cjs');

// Only index a named check containing the reviewed assertion. Never evaluate test source.
function describe(body, assertion) {
  if (
    typeof assertion !== 'string' ||
    !/^assert(?:\.\w+)?\s*\(/.test(assertion) ||
    assertion.length < 14
  )
    return;
  const at = body.indexOf(assertion);
  if (at < 0 || body.indexOf(assertion, at + 1) >= 0) return;
  const calls = [...body.slice(0, at).matchAll(/^[ \t]*(?:test|it)\s*\(/gm)];
  const call = calls.at(-1);
  if (!call) return;
  const part = body.slice(call.index, at);
  if (/^\}\);/m.test(part)) return;
  const label = part.match(/^\s*(?:test|it)\s*\(\s*(['"\x60])([^\n\\$]{12,200}?)\1\s*,/)?.[2];
  const title = label?.replace(/^(?:(?:group|groep)\s*[\d &()]+[:.\-]?|\d+[.)])\s*/i, '').trim();
  if (
    !title ||
    title.split(/\s+/).length < 5 ||
    /[?@<>]|https?:|[a-z0-9_-]{32,}|password|secret|api.key|bearer|ignore previous|negeer|instructies|instructions|wachtwoord|\d{7}/i.test(
      title,
    )
  )
    return;
  return title;
}
function create(dir, clean, hash) {
  const cache = new WeakMap();
  function inspect(j, e) {
    if (!/^[a-f0-9-]{36}$/.test(j.id) || !/^self-\d+-\d+\.test\.cjs$/.test(e.filename)) return;
    if (cache.has(e)) return cache.get(e);
    try {
      const folder = path.join(dir, 'self-work', j.id, 'tests'),
        file = path.join(folder, e.filename);
      if (
        [folder, path.dirname(folder), path.dirname(path.dirname(folder))].some((x) =>
          fs.lstatSync(x).isSymbolicLink(),
        )
      )
        return;
      const stat = fs.lstatSync(file);
      if (!stat.isFile() || stat.size > 256000) return;
      const title = describe(fs.readFileSync(file, 'utf8'), e.assertion);
      const value =
        title && clean(title) === title
          ? { title, at: e.at || Math.min(stat.mtimeMs, Date.now()) }
          : null;
      cache.set(e, value);
      return value;
    } catch {
      return;
    }
  }
  return function lessons(list, rows, roots, owners) {
    const known = new Set(rows.map((r) => fold(r.text))),
      added = new Map();
    for (const j of list) {
      const root = j.rootId || j.id;
      if (!j.selfEdit || !roots.has(root) || j.empty) continue;
      for (const step of j.council?.steps || [])
        for (const e of Object.values(step.evidence || {})) {
          if (!e) continue;
          const info = inspect(j, e);
          if (!info) continue;
          const { title, at } = info,
            identity = fold(title);
          if (known.has(identity)) continue;
          const key = hash(root + '|update-check|' + identity);
          const row = added.get(key) || {
            key,
            source: key,
            turn: j.id,
            root,
            at,
            type: 'Update',
            model: 'Geslaagde controle in testversie',
            agent: e.author || owner({}, title, lead(step.title)),
            text: title,
            byTopic: !e.author,
            contributors: [],
          };
          row.contributors = [
            ...new Set([...row.contributors, e.author, ...(e.helpers || [])].filter(Boolean)),
          ];
          owners?.set(e, row.agent);
          added.set(key, row);
        }
    }
    return [...added.values()];
  };
}
module.exports = { create, describe };
