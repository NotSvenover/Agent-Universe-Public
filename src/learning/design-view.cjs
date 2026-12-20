// Read-only visual measurements. No signed-in profile, scripts, forms or arbitrary browser requests.
const dns = require('node:dns').promises,
  https = require('node:https'),
  net = require('node:net');
const reserved = new net.BlockList();
for (const x of [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/3',
]) {
  const [ip, prefix] = x.split('/');
  reserved.addSubnet(ip, Number(prefix));
}
function allowed(u) {
  return (
    u.protocol === 'https:' &&
    !u.port &&
    !u.username &&
    !u.password &&
    !net.isIP(u.hostname) &&
    /^(?:[a-z0-9-]+\.)+[a-z]{2,24}$/.test(u.hostname) &&
    !/\.(?:local|test|invalid|internal|localhost|home|lan)$/.test(u.hostname)
  );
}
function publicIP(ip) {
  return net.isIPv4(ip) && !reserved.check(ip);
}
async function loader(url, signal) {
  const base = new URL(url);
  if (!allowed(base)) throw Error('Geen openbare website');
  const ips = await dns.resolve4(base.hostname);
  if (!ips.length || !ips.every(publicIP)) throw Error('Geen openbaar adres');
  const cache = new Map();
  let bytes = 0;
  function get(u) {
    if (!allowed(u) || u.origin !== base.origin) throw Error('Andere host');
    if (cache.has(u.href)) return cache.get(u.href);
    if (cache.size >= 65 || bytes > 8500000) throw Error('Paginagrens');
    const result = new Promise((resolve, reject) => {
      const req = https.get(
        u,
        {
          signal,
          agent: false,
          family: 4,
          lookup: (_, opts, cb) => cb(null, ips[0], 4),
          headers: { 'user-agent': 'UniverseDesign/1.0', 'accept-encoding': 'identity' },
        },
        (r) => {
          const chunks = [];
          let size = 0;
          r.on('data', (b) => {
            size += b.length;
            bytes += b.length;
            if (size > 2400000 || bytes > 10000000) r.destroy(Error('Bron te groot'));
            else chunks.push(b);
          });
          r.on('error', reject);
          r.on('end', () =>
            resolve({
              status: r.statusCode,
              contentType: r.headers['content-type'] || '',
              body: Buffer.concat(chunks),
            }),
          );
        },
      );
      req.on('error', reject);
    });
    cache.set(u.href, result);
    return result;
  }
  const robots = await get(new URL('/robots.txt', base));
  if (robots.status !== 404 && robots.status !== 200) throw Error('Geen toegang tot sitebeleid');
  const blocked = [];
  let applies = false;
  for (const raw of robots.body.toString().split('\n')) {
    const line = raw.split('#')[0].trim();
    if (/^user-agent:/i.test(line)) applies = /^user-agent:\s*(\*|universedesign)/i.test(line);
    if (applies && /^disallow:\s*\//i.test(line))
      blocked.push(
        line
          .slice(line.indexOf(':') + 1)
          .trim()
          .split('*')[0],
      );
  }
  return (u) => {
    if (blocked.some((prefix) => u.pathname.startsWith(prefix))) throw Error('Uitgesloten pad');
    return get(u);
  };
}
function inspect() {
  const visible = (e) => {
    const b = e.getBoundingClientRect();
    return (
      b.width > 2 &&
      b.height > 2 &&
      b.top < innerHeight * 1.6 &&
      b.bottom > 0 &&
      getComputedStyle(e).visibility !== 'hidden'
    );
  };
  const find = (q) => Array.from(document.querySelectorAll(q)).filter(visible);
  const heading = find('h1,h2,[role=heading]')[0],
    main = find('main,article,section,[role=main]')[0] || document.body;
  const btn = find('button,[role=button],a[class]').find(
    (e) => parseFloat(getComputedStyle(e).paddingLeft) > 6,
  );
  const font = (e) => Math.round(parseFloat(getComputedStyle(e).fontSize));
  const color = (s) => {
    const v = s.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
    return v
      ? '#' +
          v
            .slice(1)
            .map((n) => (+n).toString(16).padStart(2, '0'))
            .join('')
      : null;
  };
  const colors = new Map();
  for (const e of find('body,header,section,main,button,a,h1,h2,p,nav,footer').slice(0, 200)) {
    const s = getComputedStyle(e);
    for (const key of [s.color, s.backgroundColor]) {
      const c = color(key);
      if (c) colors.set(c, (colors.get(c) || 0) + 1);
    }
  }
  const grid = find('main,section,ul,div')
    .slice(0, 180)
    .find((e) => getComputedStyle(e).display === 'grid' && e.children.length >= 2);
  const s = grid && getComputedStyle(grid);
  const visibleElements = find('body *').slice(0, 300);
  const hasTime = (value) => value.split(',').some((part) => parseFloat(part) > 0);
  return {
    width: innerWidth,
    heading: heading ? font(heading) : 0,
    body: font(find('p')[0] || document.body),
    typeface: getComputedStyle(heading || main)
      .fontFamily.split(',')[0]
      .replace(/[^a-zA-Z0-9 -]/g, '')
      .trim()
      .slice(0, 35),
    nav: find('nav a,header a,[role=navigation] a').length,
    interactive: find('a[href],button,[role=button],input,select,textarea,[tabindex]:not([tabindex="-1"])').length,
    transitions: visibleElements.filter((e) => hasTime(getComputedStyle(e).transitionDuration)).length,
    animations: visibleElements.filter((e) => {
      const style = getComputedStyle(e);
      return style.animationName !== 'none' && hasTime(style.animationDuration);
    }).length,
    microInteractions: visibleElements.filter((e) => {
      const style = getComputedStyle(e);
      return e.matches('button,a[href],input,select,textarea,[role=button]') &&
        hasTime(style.transitionDuration) && style.transitionProperty !== 'none';
    }).length,
    accessibilityHints: find('[aria-label],[aria-labelledby],img[alt],label,[role=main],[role=navigation]').length,
    loadingHints: document.querySelectorAll('img[loading="lazy"],iframe[loading="lazy"],[aria-busy="true"],[role=progressbar]').length,
    margin: Math.max(0, Math.round((heading || main).getBoundingClientRect().left)),
    columns:
      s && s.gridTemplateColumns !== 'none' ? s.gridTemplateColumns.trim().split(/\s+/).length : 0,
    gap: s ? parseFloat(s.columnGap) || 0 : 0,
    round: btn ? getComputedStyle(btn).borderTopLeftRadius.slice(0, 12) : '',
    palette: [...colors]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map((x) => x[0]),
    content: document.body.innerText.trim().length,
    blocked:
      /captcha|access denied|just a moment|verify you are human|404 not found|enable javascript/i.test(
        document.title + ' ' + document.body.innerText.slice(0, 150),
      ),
  };
}
function summary(a, b) {
  const changes = (k, unit = '') =>
    a[k] === b[k] ? a[k] + unit : a[k] + unit + ' → ' + b[k] + unit;
  const details = [];
  if (a.heading && b.heading) details.push('kop ' + changes('heading', 'px'));
  if (a.typeface) details.push(a.typeface);
  details.push('tekst ' + changes('body', 'px'), 'linkermarge ' + changes('margin', 'px'));
  if (a.nav || b.nav) details.push('navigatielinks ' + changes('nav'));
  if (a.interactive || b.interactive) details.push('bedienbare elementen ' + changes('interactive'));
  if (a.transitions || b.transitions) details.push('overgangen ' + changes('transitions'));
  if (a.animations || b.animations) details.push('animaties ' + changes('animations'));
  if (a.columns || b.columns)
    details.push('gridkolommen ' + changes('columns'), 'tussenruimte ' + changes('gap', 'px'));
  if (a.round && b.round) details.push('hoekradius ' + changes('round'));
  const lessons = [];
  if (a.nav > b.nav)
    lessons.push('Navigatie: houd belangrijke bestemmingen bereikbaar bij minder zichtbare links op mobiel');
  else if (a.nav && b.nav)
    lessons.push('Navigatie: houd de belangrijkste bestemmingen herkenbaar op beide schermformaten');
  if (a.columns > b.columns && b.columns > 0)
    lessons.push('Responsief ontwerp: verdeel inhoud op smalle schermen over minder kolommen');
  else if (a.margin > b.margin || (a.heading && b.heading && a.heading > b.heading))
    lessons.push('Responsief ontwerp: pas marges of kopgrootte aan de beschikbare schermruimte aan');
  if (a.interactive || b.interactive)
    lessons.push(
      a.interactive > b.interactive
        ? 'Interactie: controleer of belangrijke acties op mobiel bereikbaar blijven'
        : 'Interactie: maak bedienbare elementen herkenbaar en geef zichtbare feedback',
    );
  if (a.animations || b.animations)
    lessons.push('Animaties: gebruik beweging gericht en controleer de voorkeur voor minder beweging');
  if (a.microInteractions || b.microInteractions)
    lessons.push('Micro-interacties: controleer feedback bij aanwijzen en toetsenbordfocus');
  if (a.accessibilityHints || b.accessibilityHints)
    lessons.push('Toegankelijkheid: controleer de gevonden labels en semantische structuur');
  if (a.loadingHints || b.loadingHints)
    lessons.push('Laadgedrag: reserveer ruimte voor uitgestelde inhoud en toon voortgang');
  return (
    'Desktop → mobiel · ' +
    details.join(' · ') +
    '. Kleuren desktop ' +
    a.palette.slice(0, 4).join(', ') +
    ' · mobiel ' +
    b.palette.slice(0, 4).join(', ') +
    '.' +
    (lessons.length ? ' Ontwerplessen · ' + lessons.join(' · ') + '.' : '')
  );
}
async function scan(url, signal, load = loader) {
  const { chromium } = require('../../providers/node_modules/playwright');
  const read = await load(url, signal);
  signal.throwIfAborted();
  const browser = await chromium.launch({ channel: 'msedge', headless: true, timeout: 8500 });
  const close = () => browser.close().catch(() => {});
  signal.addEventListener('abort', close, { once: true });
  try {
    signal.throwIfAborted();
    const context = await browser.newContext({
      javaScriptEnabled: false,
      serviceWorkers: 'block',
      acceptDownloads: false,
      permissions: [],
      reducedMotion: 'reduce',
    });
    let styles = 0;
    await context.route('**/*', async (route) => {
      const request = route.request(),
        kind = request.resourceType();
      try {
        if (
          !['document', 'stylesheet', 'image', 'font'].includes(kind) ||
          request.method() !== 'GET' ||
          (kind === 'document' && request.url() !== url)
        )
          throw Error();
        const parsed = new URL(request.url());
        if (!['http:', 'https:'].includes(parsed.protocol) || parsed.hostname !== new URL(url).hostname)
          throw Error();
        const u = parsed;
        const resp = await read(u);
        if (resp.status !== 200 || (kind === 'document' && !resp.contentType.includes('text/html')))
          throw Error();
        if (kind === 'stylesheet') styles++;
        await route.fulfill({
          ...resp,
          headers: {
            'Content-Security-Policy':
              "default-src 'none'; script-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; frame-src 'none'; form-action 'none'; base-uri 'none'",
          },
        });
      } catch {
        await route.abort().catch(() => {});
      }
    });
    const page = await context.newPage();
    const views = [],
      previews = [];
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(url, { waitUntil: 'load', timeout: 11500 });
      const result = await page.evaluate(inspect);
      if (
        result.blocked ||
        result.content < 70 ||
        (!styles && !(await page.locator('style,[style]').count()))
      )
        throw Error('Geen betrouwbare opmaak');
      views.push(result);
      previews.push(await page.screenshot({ type: 'jpeg', quality: 68, timeout: 3500 }));
    }
    return { views, previews, text: summary(...views) };
  } finally {
    signal.removeEventListener('abort', close);
    await close();
  }
}
module.exports = { scan, allowed, publicIP, summary };
