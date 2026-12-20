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
  const principles = [];
  const components = new Map();
  for (const match of s.matchAll(/<([A-Z][A-Za-z0-9_]*)\b(?=[\s/>])/g)) {
    const name = match[1];
    if (!/^(?:View|Text|Image|ScrollView|Fragment|Pressable|SafeAreaView)$/.test(name))
      components.set(name, (components.get(name) || 0) + 1);
  }
  const repeated = [...components.values()].filter((count) => count >= 2);
  if (repeated.length)
    principles.push('Componentarchitectuur: ' + repeated.length + ' herhaalde componenttypen. Bundel terugkerende onderdelen in herbruikbare componenten.');
  const sizesFound = [...new Set(Array.from(
    s.matchAll(/\b(?:fontSize\s*:\s*(\d{1,3})(?![\w.])|font-size\s*:\s*(\d{1,3})px\b)/gi),
    (m) => Number(m[1] || m[2]),
  ))].filter((n) => n >= 8 && n <= 160).sort((a, b) => a - b);
  if (sizesFound.length >= 2 && sizesFound[sizesFound.length - 1] >= sizesFound[0] * 1.25)
    principles.push('Visuele hiërarchie: lettergroottes van ' + sizesFound[0] + ' tot ' + sizesFound[sizesFound.length - 1] + '. Gebruik een duidelijk grootteverschil tussen koppen en lopende tekst.');
  for (const file of files) {
    const css = file.body.replace(/\/\*[\s\S]*?\*\//g, '');
    const media = /@media\s*\(\s*(max|min)-width\s*:\s*(\d{2,4})px\s*\)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/gi;
    const base = css.replace(media, '');
    const columns = (text) => {
      const result = new Map();
      for (const rule of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const count = /\bgrid-template-columns\s*:\s*repeat\(\s*([1-9]\d?)\s*,/i.exec(rule[2]);
        if (count) result.set(rule[1].trim(), Number(count[1]));
        else if (/\bgrid-template-columns\s*:\s*1fr\s*(?:;|$)/i.test(rule[2])) result.set(rule[1].trim(), 1);
      }
      return result;
    };
    const defaults = columns(base);
    let difference = '';
    for (const query of css.matchAll(media)) {
      for (const [selector, count] of columns(query[3])) {
        const original = defaults.get(selector);
        if (!original || original === count) continue;
        const mobile = query[1].toLowerCase() === 'max' ? count : original;
        const desktop = query[1].toLowerCase() === 'max' ? original : count;
        difference = 'Desktop en mobiel: ' + desktop + ' kolommen op brede schermen en ' + mobile + ' op smalle schermen bij een breekpunt van ' + query[2] + ' px. Pas het raster aan de beschikbare ruimte aan.';
        break;
      }
      if (difference) break;
    }
    if (difference) {
      principles.push(difference);
      break;
    }
  }
  const patterns = [
    ['Indeling', /display\s*:\s*(?:grid|flex)\b|\bflexDirection\s*:/i, 'Groepeer inhoud in een flexibel raster.'],
    ['Typografie', /\b(?:font-size|fontSize|fontFamily|font-family|line-height|lineHeight)\s*:/i, 'Stem lettergrootte en regelhoogte op elkaar af.'],
    ['Kleurpalet', /#[0-9a-f]{6}\b|\btheme\.colors\b/i, 'Geef kleuren vaste functies.'],
    ['Afstanden', /\b(?:gap|padding|margin|rowGap|columnGap)(?:-\w+)?\s*:/i, 'Gebruik een vaste ruimteschaal.'],
    ['Navigatie', /<nav\b|\b(?:TabNavigator|BottomTab|TabBar|NavigationContainer)\b|role\s*=\s*['"]navigation['"]/i, 'Houd belangrijke routes herkenbaar.'],
    ['Responsiviteit', /@(?:media|container)\b|\b(?:useWindowDimensions|Dimensions\.get)\b/i, 'Laat inhoud het breekpunt bepalen.'],
    ['Interactie', /\b(?:onClick|onPress|onChange|onKeyDown)\s*=|<button\b/i, 'Geef acties directe feedback.'],
    ['Animaties', /@keyframes\b|\b(?:animation|animation-name)\s*:|\b(?:useAnimatedStyle|withTiming)\s*\(|\.animate\s*\(/i, 'Gebruik beweging om aandacht te sturen.'],
    ['Micro-interacties', /:(?:hover|active|focus-visible)\b|\b(?:onPressIn|onPressOut)\s*=/i, 'Maak bedieningsstatussen zichtbaar.'],
    ['Overgangen', /\b(?:transition(?:-duration|-property)?|transitionDuration)\s*:/i, 'Beperk overgangen tot relevante eigenschappen.'],
    ['Toegankelijkheid', /\baria-[\w-]+\s*=|\b(?:accessibilityLabel|accessibilityRole|alt)\s*=|:focus-visible\b|prefers-reduced-motion/i, 'Controleer labels, focus en bewegingsvoorkeuren.'],
    ['Laadgedrag', /\bloading\s*=\s*['"]lazy['"]|\b(?:IntersectionObserver|Suspense|ActivityIndicator|Skeleton)\b|\baria-busy\s*=/i, 'Reserveer ruimte voor uitgestelde inhoud.'],
  ];
  const observations = patterns.filter(([, rule]) => rule.test(s));
  if (!features.length && !principles.length && !observations.length) return null;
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
  const palette = [...new Set(s.match(/#[0-9a-f]{6}\b/gi) || [])].slice(0, 5);
  const parts = ['Stijlkenmerken in ' + files.length + ' openbare bronbestanden'];
  if (observations.length) parts.push(observations.map(([label]) => label).join(', '));
  const append = (value) => {
    if (value && parts.join(' · ').length + value.length + 3 <= 849) parts.push(value);
  };
  for (const principle of principles) append(principle);
  for (const size of sizes) append(size);
  append(features.join(', '));
  if (observations.length) {
    append('Maak een eigen ontwerp met deze patronen.');
    for (const [, , lesson] of observations) append(lesson);
  }
  return {
    text: parts.join(' · '),
    files: files.map((f) => f.url),
    palette,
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
