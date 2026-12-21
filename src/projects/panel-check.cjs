// Trusted layout probe. Never run candidate JavaScript or open a user profile.
function panelProbe(probe) {
  const text = probe?.proposal || '';
  return /sidePanel/.test(text) && /app\.css/.test(text) && /width|box-sizing/.test(text);
}
async function measure(css, signal) {
  signal.throwIfAborted();
  const { chromium } = require('../../providers/node_modules/playwright');
  const browser = await chromium.launch({ channel: 'msedge', headless: true, timeout: 8000 });
  const close = () => browser.close().catch(() => {});
  const timer = setTimeout(close, 6000);
  signal.addEventListener('abort', close, { once: true });
  try {
    signal.throwIfAborted();
    const context = await browser.newContext({
      offline: true,
      javaScriptEnabled: false,
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    await context.route('**/*', (route) => route.abort());
    const page = await context.newPage();
    await page.setContent(
      '<!doctype html><body class="panelOpen"><main><section></section><aside id="sidePanel"></aside></main></body>',
    );
    await page.evaluate((text) => {
      const style = document.createElement('style');
      style.textContent = text;
      document.head.appendChild(style);
    }, css);
    const rows = [];
    for (const width of [390, 900, 901, 1440]) {
      signal.throwIfAborted();
      await page.setViewportSize({ width, height: 800 });
      rows.push(
        await page.evaluate(() => {
          const panel = document.querySelector('#sidePanel'),
            main = document.querySelector('main');
          const style = getComputedStyle(panel),
            grid = getComputedStyle(main);
          const size = panel.getBoundingClientRect().width,
            columns = grid.gridTemplateColumns.split(' ');
          const track = parseFloat(columns.at(-1)),
            margin = parseFloat(style.marginLeft) + parseFloat(style.marginRight);
          return {
            width: innerWidth,
            size,
            track,
            margin,
            border: style.borderLeftWidth,
            box: style.boxSizing,
            grid: grid.display,
            columns: columns.length,
          };
        }),
      );
    }
    return rows;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', close);
    await close();
  }
}
function valid(rows) {
  return [390, 900, 901, 1440].every((width, i) => {
    const r = rows[i];
    return (
      r?.width === width &&
      r.grid === 'grid' &&
      r.columns === (width <= 900 ? 1 : 2) &&
      r.size > 0 &&
      r.track <= width &&
      r.box === 'border-box' &&
      r.border === '1px' &&
      Math.abs(r.size + r.margin - r.track) < 1
    );
  });
}
async function diagnose(step, readCss, signal, run = measure) {
  if (!panelProbe(step.failedProbe)) return '';
  signal.throwIfAborted();
  const advice =
    'Check the CSS cascade across ALL matching selectors and media blocks. Never use the first match as computed style. Preserve all requirements and tests.';
  try {
    const rows = await run(readCss(), signal);
    signal.throwIfAborted();
    const fits = valid(rows);
    step.panelCheck = { rows, at: Date.now(), fits };
    const sizes = rows
      .map((r) => r.width + 'px: ' + Math.round(r.size + r.margin) + '/' + Math.round(r.track))
      .join(', ');
    if (
      fits &&
      /css\.match\s*\(/.test(step.failedProbe.proposal) &&
      /Assertion/.test(step.failedProbe.message)
    ) {
      delete step.failedProbe;
      return (
        'Edge fixture fits (outer/track ' +
        sizes +
        '). Replace the rejected first-match test with a cascade-aware test. This is diagnostic only. ' +
        advice
      );
    }
    return (
      'Edge fixture ' +
      (fits ? 'fits' : 'failed') +
      ' (outer/track ' +
      sizes +
      '). ' +
      advice +
      ' Failure: ' +
      step.failedProbe.message
    );
  } catch {
    signal.throwIfAborted();
    delete step.panelCheck;
    return 'Edge measurement unavailable. ' + advice + ' Failure: ' + step.failedProbe.message;
  }
}
module.exports = { panelProbe, measure, valid, diagnose };
