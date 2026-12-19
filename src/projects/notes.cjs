const APP_ROOT = require('../core/root.cjs');
const fs = require('fs'),
  p = require('path'),
  { pathToFileURL } = require('url');
const vaultID = '2d1af52bedc99c63';
function sync(jobs) {
  const vault = JSON.parse(fs.readFileSync(p.join(process.env.APPDATA, 'obsidian/obsidian.json')))
    .vaults[vaultID]?.path;
  if (!vault || !fs.existsSync(p.join(vault, 'Agent Universe/Missies'))) return;
  const start = '<!-- universe:start -->',
    end = '<!-- universe:end -->';
  function update(name, body) {
    let file = p.join(vault, 'Agent Universe', name + '.md'),
      block = start + '\n' + body + '\n' + end;
    if (!fs.existsSync(file))
      return fs.writeFileSync(
        file,
        block +
          (name.startsWith('Missies/') ? '\n\n## Gedeeld met agents\n\n' : '') +
          '\n## Eigen aantekeningen\n',
        { flag: 'wx' },
      );
    let old = fs.readFileSync(file, 'utf8'),
      i = old.indexOf(start),
      k = old.indexOf(end);
    if (i < 0 || k < i) return;
    let next = old.slice(0, i) + block + old.slice(k + end.length);
    if (next !== old) fs.writeFileSync(file, next);
  }
  let index = [
    '[[00 Overzicht]]',
    '# Bouwmissies',
    'Status en looptijden worden bijgewerkt bij een fasewisseling. Schrijf je eigen notities onder het automatische gedeelte.',
    '',
  ];
  for (let j of jobs) {
    if (
      !j.project ||
      !/^[a-f0-9-]{36}$/.test(j.id) ||
      p.resolve(j.project) !== p.join(APP_ROOT, 'Projecten', j.id)
    )
      continue;
    let title =
      j.title?.replace(/[^\p{L}\p{N} _.-]/gu, '') ||
      (j.id === '018ba0fe-f02f-4eab-a490-b2aa33ce16cb'
        ? 'CLIPVERSE'
        : 'Project ' + j.id.slice(0, 8));
    let day = new Date(j.created).toLocaleString('nl-NL');
    index.push(
      '- [[Agent Universe/Missies/' + j.id + '|' + title + ']] · ' + j.state + ' · ' + day,
    );
    let lines = [
      '[[Missieoverzicht]]',
      '# ' + title,
      '**' + j.state + '** · gestart op ' + day,
      '[Open projectmap](' + pathToFileURL(j.project).href + ')',
      '',
      '| Agent | Status | Duur |',
      '| --- | --- | --- |',
    ];
    for (let a of j.team)
      lines.push(
        '| ' +
          a.name.replace(/[^\p{L}\p{N} -]/gu, '') +
          ' | ' +
          a.state +
          ' | ' +
          (a.end && a.start ? Math.round((a.end - a.start) / 1000) + ' s' : '—') +
          ' |',
      );
    if (j.parallel || j.council) {
      lines.push(
        '',
        '## Overdracht',
        'Deel alleen projectinformatie onder **Gedeeld met agents**. De volgende agent leest maximaal 4000 tekens als delen aanstaat.',
        'Delen staat ' + (j.memory ? 'aan.' : 'uit.'),
      );
      const last = j.team.at(-1);
      if (j.state === 'Klaar' && last?.state === 'Klaar') {
        const { insights } = require('../memory/insights.cjs'),
          { clean } = require('../memory/memory.cjs');
        for (const point of insights(clean(last.result), j.task))
          lines.push('- ' + point.replace(/[\r\n<>!#*\[\]|`]/g, ' '));
      }
    }
    if (fs.existsSync(j.project))
      for (let f of fs.readdirSync(j.project).filter((n) => /^[\w .-]+\.md$/i.test(n)))
        lines.push('\n[' + f + '](' + pathToFileURL(p.join(j.project, f)).href + ')');
    update('Missies/' + j.id, lines.join('\n'));
  }
  update('Missieoverzicht', index.join('\n'));
}
module.exports = sync;
if (require.main === module) {
  const dir = p.join(process.env.LOCALAPPDATA, 'AgentUniverse');
  const v2 = p.join(dir, 'missions-v2.json');
  sync([
    ...(fs.existsSync(v2) ? JSON.parse(fs.readFileSync(v2)) : []),
    ...JSON.parse(fs.readFileSync(p.join(dir, 'missions.json'))),
  ]);
}

module.exports.memory = function (j) {
  if (!j.memory || !/^[a-f0-9-]{36}$/.test(j.id)) return '';
  const vault = JSON.parse(fs.readFileSync(p.join(process.env.APPDATA, 'obsidian/obsidian.json')))
    .vaults[vaultID]?.path;
  const file = p.join(vault, 'Agent Universe/Missies', j.id + '.md');
  if (!fs.lstatSync(file).isFile()) return '';
  const body = fs.readFileSync(file, 'utf8').split('<!-- universe:end -->')[1] || '';
  return (
    body.match(/^## Gedeeld met agents[ \t]*\r?\n([\s\S]*?)(?=^#{1,2} |(?![\s\S]))/m)?.[1] || ''
  )
    .trim()
    .slice(0, 4000);
};
