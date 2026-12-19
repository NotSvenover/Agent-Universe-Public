const crypto = require('node:crypto');
const lists = [
  'https://raw.githubusercontent.com/awesome-selfhosted/awesome-selfhosted/master/README.md',
  'https://raw.githubusercontent.com/ReactNativeNews/React-Native-Apps/master/README.md',
];
const keyFor = (s) =>
  crypto
    .createHash('sha256')
    .update('design:' + s)
    .digest('hex');
const repoOK = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,80}\/[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/;
async function get(url, signal, max = 2200000) {
  const r = await fetch(url, {
    headers: { 'User-Agent': 'UniverseDesign/1.0' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    redirect: 'error',
  });
  if (!r.ok) {
    if (
      new URL(url).hostname === 'api.github.com' &&
      (r.status === 429 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0'))
    )
      throw Object.assign(Error('GitHub API-limiet bereikt'), { code: 'GITHUB_LIMIT' });
    throw Error('Documentatie niet beschikbaar');
  }
  let size = 0;
  const buffers = [];
  for await (const b of r.body) {
    size += b.length;
    if (size > max) throw Error('Te groot');
    buffers.push(b);
  }
  return Buffer.concat(buffers).toString('utf8');
}
function discover(web, apps) {
  const pages = new Map(),
    repos = new Map();
  let useful = false;
  const add = (repo) => {
    if (repoOK.test(repo) && repo !== 'ReactNativeNews/React-Native-Apps')
      repos.set(repo, {
        area: 'Appcode',
        repo,
        key: keyFor(repo),
        title: repo,
        url: 'https://github.com/' + repo,
      });
  };
  for (const line of web.split('\n')) {
    if (line.startsWith('### '))
      useful =
        /^### (Bookmarks|Calendar|Note-taking|Office Suites|Personal Dashboards|Photo Galleries|Task Management)/.test(
          line,
        );
    if (!useful) continue;
    const m = line.match(
      /^- \[[^\]]+\]\((https:\/\/[^()\s]+)\).+?\[Source Code\]\(https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\)/i,
    );
    if (!m || !repoOK.test(m[2])) continue;
    try {
      const u = new URL(m[1]);
      if (
        !require('./design-view.cjs').allowed(u) ||
        u.search ||
        u.hash ||
        u.hostname === 'github.com'
      )
        continue;
      pages.set(u.hostname, {
        area: 'Webdesign',
        key: keyFor(u.href),
        url: u.href,
        title: u.hostname,
        repo: m[2],
      });
    } catch {}
  }
  for (const m of apps.matchAll(/https:\/\/github\.com\/([\w.-]+\/[\w.-]+)/g)) add(m[1]);
  for (const p of pages.values()) add(p.repo);
  return [[...pages.values()], [...repos.values()]];
}
async function find(signal) {
  const docs = await Promise.all(lists.map((u) => get(u, signal).catch(() => '')));
  return discover(...docs);
}
function analyze(files) {
  const s = files.map((f) => f.body).join('\n');
  const styles = [
    ['Flexbox', /\b(flexDirection|alignItems|justifyContent)\s*[:=]|display:\s*flex/i],
    ['CSS Grid', /display:\s*grid|gridTemplateColumns/i],
    ['thema’s', /\b(useTheme|ThemeProvider|useColorScheme|prefers-color-scheme|darkMode)\b/],
    ['schermbreedte', /useWindowDimensions|Dimensions\.get|@media\s*\(/],
    ['veilige schermranden', /SafeAreaView|useSafeAreaInsets/],
    ['animaties', /useAnimatedStyle|Animated\.|@keyframes|withTiming/],
    ['herbruikbare stijlen', /StyleSheet\.create|styled\.|className=/],
    ['tabnavigatie', /BottomTab|TabNavigator|TabBar/],
    ['lange lijsten', /FlatList|SectionList|FlashList/],
    ['pictogrammen', /Icon\b|lucide-react|vector-icons/],
    ['afrondingen', /borderRadius|border-radius|rounded-/],
    ['gedeelde kleurwaarden', /colors\.|theme\.colors|var\(--/],
  ];
  const features = styles.filter(([, re]) => re.test(s)).map(([label]) => label);
  if (!features.length) return null;
  const values = (prop) =>
    [
      ...new Set(
        Array.from(
          s.matchAll(new RegExp('\\b' + prop + '\\s*:\\s*(\\d{1,3})\\b', 'g')),
          (m) => m[1],
        ),
      ),
    ].slice(0, 4);
  const sizes = [
    ['fontSize', 'lettergrootte'],
    ['padding', 'ruimte'],
    ['borderRadius', 'hoekradius'],
  ]
    .map(([key, title]) => (values(key).length ? title + ' ' + values(key).join('/') : null))
    .filter(Boolean);
  return {
    text:
      'Stijlkenmerken in ' +
      files.length +
      ' openbare bronbestanden · ' +
      features.join(', ') +
      '. ' +
      sizes.join(' · '),
    files: files.map((f) => f.url),
    palette: [...new Set(s.match(/#[0-9a-f]{6}\b/gi) || [])].slice(0, 5),
  };
}
async function app(src, signal) {
  if (!repoOK.test(src.repo)) throw Error('Ongeldige repo');
  const base = 'https://api.github.com/repos/' + src.repo;
  const info = JSON.parse(await get(base, signal));
  if (
    !info.license?.spdx_id ||
    ['NOASSERTION', 'NONE'].includes(info.license.spdx_id) ||
    info.private
  )
    throw Error('Licentie onbekend');
  const tree = JSON.parse(await get(base + '/git/trees/HEAD?recursive=1', signal, 4500000));
  if (!/^[a-f0-9]{40}$/.test(tree.sha)) throw Error('Geen versie');
  const candidates = tree.tree.filter(
    (x) =>
      x.type === 'blob' &&
      x.mode === '100644' &&
      x.size < 120000 &&
      /\.(?:tsx|jsx|vue|css|scss|js|ts)$/.test(x.path) &&
      !/(?:test|generated|\.min\.|node_modules|\/dist\/|\.config|\.spec|\/vendor\/)/i.test(
        x.path,
      ) &&
      /(?:theme|layout|styles?|button|navigation|screen|header|home|component|colors?|app\.)/i.test(
        x.path,
      ),
  );
  const files = [];
  for (const re of [
    /theme|color|styles?\./i,
    /layout|navigation|header|home|screen/i,
    /button|card|component/i,
    /app\./i,
  ]) {
    const item = candidates.find((x) => re.test(x.path) && !files.some((f) => f.path === x.path));
    if (!item) continue;
    const name = item.path.split('/').map(encodeURIComponent).join('/');
    const body = await get(
      'https://raw.githubusercontent.com/' + src.repo + '/' + tree.sha + '/' + name,
      signal,
      130000,
    ).catch(() => '');
    if (body)
      files.push({ path: item.path, body, url: src.url + '/blob/' + tree.sha + '/' + name });
  }
  const result = analyze(files);
  if (!result) throw Error('Geen zichtbare stijlkenmerken');
  return { ...result, license: info.license.spdx_id };
}
module.exports = { discover, find, app, analyze, keyFor };
