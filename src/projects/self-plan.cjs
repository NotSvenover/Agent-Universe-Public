const source = require('./project-files.cjs'),
  root = require('../core/root.cjs');
const path = require('node:path');
const topics = [
  [
    /self.modif|autonomous execution|self.evaluation|zelfaanpass|zelfstandig/i,
    'projects/self-edit chat/project-edit projects/self-plan ai/self-work ai/council',
  ],
  [
    /shared knowledge|cross.chat|memory|memories|retrieval|knowledge system|geheugen|ophalen/i,
    'memory/memory memory/insights memory/roblox-library ai/council',
  ],
  [
    /learn|duplicate|research|knowledge collection|semantic|verbeteren|dedup/i,
    'learning/learning learning/learning-topics learning/research-review memory/memory',
  ],
  [
    /design|website|visual learning/i,
    'learning/design-discovery learning/design-view learning/learning',
  ],
  [/brain|brein|particle|visualization/i, 'brain/memory brain/scene memory/memory'],
  [
    /simultaneous|parallel|statistics|dashboard|session|statistiek/i,
    'learning/learning-pool learning/learning-session brain/memory learning/learning',
  ],
  [
    /storage|database|scalab|indexing|opslag/i,
    'memory/memory learning/learning learning/learning-session',
  ],
  [
    /codex|token|budget|provider limit/i,
    'usage/daily-budget usage/usage ai/fleet learning/research-review',
  ],
  [/multi.agent|agents|routing|model selection/i, 'ai/council ai/fleet ai/routing'],
  [/update|bijwerk/i, 'core/program-updates updates/update core/server'],
  [
    /roblox|game development|studio/i,
    'ai/studio-work ai/studio-evidence ai/studio-policy projects/studio-session',
  ],
  [
    /implementation strategy|verification|testing|tests/i,
    'ai/self-work projects/self-plan projects/self-edit',
  ],
  [/chat|gesprek/i, 'chat/chat app/app chat/project-edit'],
  [/network|netwerk/i, 'network/panel ai/fleet'],
];
function split(task) {
  const text = task.replace(/^\/universe\s+/i, '').trim();
  const matches = [
    ...text.matchAll(
      /^(?:#{1,4}\s+)?(?:\d{1,2}[.)]\s+([A-Z][A-Z ,&/-]{5,})|#{1,3}\s+([^\n]+))\s*$/gm,
    ),
  ];
  const sections =
    matches.length >= 2
      ? matches.map((m, i) => ({
          title: (m[1] || m[2]).trim(),
          goal: text.slice(m.index, matches[i + 1]?.index).trim(),
        }))
      : [{ title: text.split('\n')[0].replace(/^#{1,4}\s+/, '').slice(0, 100), goal: text }];
  if (matches.length >= 2) sections[0].goal = text.slice(0, matches[0].index) + sections[0].goal;
  return sections.flatMap((section) => {
    if (!/implementation strategy|implementatiestrategie/i.test(section.title)) return [section];
    const phases = [...section.goal.matchAll(/^[ \t]*(?:[-*][ \t]+)?(?:Phase|Fase)[ \t]+(\d+)[ \t]*(?:[—–:.-])[ \t]*([^\r\n]+)$/gim)];
    if (!phases.length && /^(?:#{1,4}[ \t]+)?(?:\d{1,2}[.)][ \t]+)?(?:implementation strategy|implementatiestrategie)[ \t]*$/i.test(section.goal)) {
      const defaults = [
        'Inspecteer de bestaande architectuur en herstel de routing voor zelfaanpassing.',
        'Centraliseer de kennisopslag en het ophalen van kennis tussen chats.',
        'Detecteer dubbele kennis intelligent en voeg overeenkomstige kennis samen.',
        'Verbeter autonoom onderzoek en kennisextractie.',
        'Verbeter de samenwerking tussen agents en het adaptief ophalen van kennis.',
        'Koppel live breinupdates en leerstatistieken.',
        'Verbeter de ontwikkelkennis voor Roblox, websites en applicaties.',
        'Optimaliseer prestaties, betrouwbaarheid en het verwerken van updates.',
        'Voer integratietests en regressietests uit.',
      ];
      const label = /implementatiestrategie/i.test(section.title) ? 'Fase' : 'Phase';
      return defaults.map((description, i) => {
        const title = `${label} ${i + 1} — ${description}`;
        return {
          title,
          phase: i + 1,
          goal: [title, section.goal].join('\n\n'),
        };
      });
    }
    if (phases.length < 2 || !phases.every((m, i) => Number(m[1]) === i + 1)) return [section];
    const prefix = section.goal.slice(0, phases[0].index).trim();
    const last = phases.at(-1);
    const tail = section.goal.slice(last.index + last[0].length);
    const boundary = tail.search(/\r?\n[ \t]*\r?\n/);
    const end = boundary < 0 ? section.goal.length : last.index + last[0].length + boundary;
    const suffix = section.goal.slice(end).trim();
    return phases.map((m, i) => ({
      title: m[0].trim(),
      phase: i + 1,
      goal: [section.goal.slice(m.index, phases[i + 1]?.index ?? end).trim(), prefix, suffix]
        .filter(Boolean).join('\n\n'),
    }));
  });
}
function inventory() {
  const files = new Map();
  for (const { name } of source.list(root,(name,isDir)=>!isDir||!/^(?:pre-\d|probe-\d|originals-before-|tests$|sync-|local-backups$|self-work$)/i.test(name))) {
    if (/vault\.cjs|credential|secret|device-sync|desktop\.cjs|setup|auth\.|local-ai\.cjs/i.test(name))continue;
    if (!/\.(?:cjs|js|css|html)$/i.test(name) || /\.(?:test|spec)\.[^.]+$/i.test(name)) continue;
    try {
      const item = source.read(root, name);
      if (item) files.set(name, item);
    } catch {}
  }
  return files;
}
function connections(files) {
  const graph = new Map([...files.keys()].map((name) => [name, new Set()]));
  const extensions = ['', '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.css', '.html'];
  for (const [name, file] of files) {
    const references = /(?:\brequire\s*\(\s*|\bimport\s*\(?\s*|\bfrom\s*|\b(?:src|href)\s*=\s*)['"](\.{1,2}\/[^'"?#]+)(?:[?#][^'"]*)?['"]/g;
    for (const match of file.text.matchAll(references)) {
      const base = path.posix.join(path.posix.dirname(name), match[1]);
      const dependency = [base, base + '/index'].flatMap((prefix) => extensions.map((ext) => prefix + ext)).find((candidate) => files.has(candidate));
      if (!dependency || dependency === name) continue;
      graph.get(name).add(dependency);
      graph.get(dependency).add(name);
    }
  }
  return graph;
}
// Select the interface itself before modules that only mention design or chats.
const chatAreas = [
  [/message composer|chat composer|invoerveld/i, ['app.js', 'index.html', 'app.css', 'desktop-send.js'], ["$('#composer').onsubmit", 'id="composer"', '#composer {']],
  [/conversation sidebar|chat sidebar|gesprekszijbalk/i, ['app.js', 'index.html', 'app.css', 'src/chat/chat.cjs'], ['function sidebar(', 'id="sidePanel"', '#sidePanel']],
  [/agent overview|agentenoverzicht/i, ['app.js','app.css','index.html','ui/brain/memory.js'], ['function flow(', '#monitor','id="monitor"']],
  [/visual redesign|chat (?:design|layout|interface)|chatweergave/i, ['app.css','index.html','app.js','panelen.css'], ['#dialog', 'id="thread"', 'function chatRender(']],
  [/response quality and presentation|message rendering|berichtweergave/i, ['app.js','app.css','index.html','src/chat/chat.cjs'], ['function chatRender(', '#dialog','id="dialog"']],
];
function chatArea(title) {
  const match = chatAreas.find(([pattern]) => pattern.test(title));
  if (!match) return new Map();
  return new Map(match[1].map((file, i) => [
    file.includes('/') ? file : 'ui/app/' + file,
    { weight: 420 - i * 70, anchor: match[2][i] },
  ]));
}
function rank({ title, goal }, files, graph = connections(files)) {
  const area = chatArea(title);
  const scores = new Map();
  const relevant = goal.split('\n').filter((line) => !/\b(?:not|never|avoid|niet|geen|unrelated|example)\b/i.test(line)).join('\n');
  const terms = [...new Set((title + '\n' + relevant).toLowerCase().match(/[a-z_][a-z0-9_]{3,}/g) || [])].slice(0, 100);
  const identifiers = new Set((relevant.match(/\b[A-Za-z_$][\w$]*\b/g) || []).filter((word) => /[a-z][A-Z]|[a-z]_[a-z]/.test(word)).map((word) => word.toLowerCase()));
  for (const [name, file] of files) {
    let score = area.get(name)?.weight || 0;
    if (
      !area.has(name) &&
      /\.css$/i.test(name) &&
      !/css|stylesheet|styling|theme|layout|typography|kleur/i.test(title)
    )
      score -= 65;
    if (/live brain|visualization/i.test(title) && /ui\/brain\/(scene|memory)\.js$/.test(name))
      score += 75;
    if (/duplicate|dedup/i.test(title) && name === 'src/learning/duplicate.cjs') score += 160;
    const short = name.replace(/^(src|ui)\//, '').replace(/\.\w+$/, '');
    for (const [regex, list] of topics) {
      const i = list.split(' ').indexOf(short);
      if (i >= 0) score += regex.test(title) ? 100 - i * 14 : regex.test(goal) ? 6 - i : 0;
    }
    for (const line of goal.split('\n'))
      if (line.includes(name) && !/\b(?:not|never|avoid|niet|geen|unrelated|example)\b/i.test(line))
        score += 500;
    const implementation = file.text.toLowerCase();
    const filename = short.toLowerCase();
    for (const word of terms) {
      if (filename.includes(word)) score += 20;
      if (implementation.includes(word)) score += identifiers.has(word) ? 120 : 1;
    }
    scores.set(name, score);
  }
  const direct = new Map(scores);
  for (const [name, score] of direct) {
    if (score <= 0) continue;
    const neighbors = graph.get(name);
    for (const neighbor of neighbors) {
      scores.set(neighbor, scores.get(neighbor) + Math.min(60, score * 0.4) / Math.sqrt(neighbors.size));
    }
  }
  return [...scores.keys()].sort((a, b) => scores.get(b) - scores.get(a) || a.localeCompare(b));
}
function select(task, files = inventory()) {
  const graph = connections(files);
  const groups = split(task).map((part) => rank(part, files, graph));
  return [...new Set(Array.from({ length: 10 }, (_, i) => groups.map((group) => group[i])).flat())]
    .filter(Boolean)
    .slice(0, 10)
    .map((n) => files.get(n));
}
module.exports = { split, inventory, rank, select, chatArea };
