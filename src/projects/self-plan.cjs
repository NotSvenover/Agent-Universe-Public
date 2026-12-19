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
      : [{ title: text.split('\n')[0].slice(0, 100), goal: text }];
  if (matches.length >= 2) sections[0].goal = text.slice(0, matches[0].index) + sections[0].goal;
  return sections;
}
function inventory() {
  const files = new Map();
  for (const folder of ['src', 'ui']) {
    for (const { name } of source.list(path.join(root, folder))) {
      const n = folder + '/' + name;
      if (
        !/\.(?:cjs|js|css|html)$/.test(n) ||
        /vault\.cjs|credential|secret|device-sync|desktop\.cjs|setup|auth\.|local-ai\.cjs/i.test(n)
      )
        continue;
      try {
        const item = source.read(root, n);
        if (item) files.set(n, item);
      } catch {}
    }
  }
  return files;
}
function rank({ title, goal }, files) {
  const scores = new Map();
  const terms = [...new Set(title.toLowerCase().match(/[a-z]{5,}/g) || [])];
  for (const [name, file] of files) {
    let score = 0;
    if (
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
    for (const word of terms) {
      if (short.includes(word)) score += 20;
      if (file.text.toLowerCase().includes(word)) score++;
    }
    scores.set(name, score);
  }
  const sorted = () => [...scores.keys()].sort((a, b) => scores.get(b) - scores.get(a));
  for (const n of sorted().slice(0, 3)) {
    for (const m of files.get(n).text.matchAll(/require\(['"](\.[^'"]+)['"]\)/g)) {
      const dep = path.posix.join(path.posix.dirname(n), m[1]);
      if (scores.has(dep)) scores.set(dep, scores.get(dep) + 4);
    }
  }
  return sorted();
}
function select(task, files = inventory()) {
  const groups = split(task).map((part) => rank(part, files));
  return [...new Set([0, 1, 2, 3].flatMap((i) => groups.map((g) => g[i])))]
    .filter(Boolean)
    .slice(0, 10)
    .map((n) => files.get(n));
}
module.exports = { split, inventory, rank, select };
