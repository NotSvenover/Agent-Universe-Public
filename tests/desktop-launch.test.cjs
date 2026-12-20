const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../ui/updates/update.js'), 'utf8');
function fixture(topics = null) {
  const controls = {
    programDialog: {
      showModal() {
        this.open = true;
      },
    },
  };
  const button = { dataset: {}, setAttribute() {}, querySelector: () => ({}) };
  let timer,
    blocked = '',
    applied = 0,
    reloads = 0;
  vm.runInNewContext(source, {
    document: {
      querySelector: (s) =>
        s === '#learnTopics'
          ? topics
          : s === '#atlasRail'
            ? { insertBefore() {}, querySelector() {} }
            : null,
      body: { classList: { contains: () => false } },
      createElement: () => button,
      getElementById: (id) => (controls[id] ??= {}),
    },
    window: { addEventListener() {} },
    routeSettings: { appVersion: 'v0.51.0' },
    jobs: [],
    url: 'local',
    sending: false,
    sendingRoots: new Set(),
    preparing: new Set(),
    pendingMedia: new Map(),
    clearTimeout() {},
    setTimeout(fn, ms) {
      if (ms === 500) fn();
      else timer = fn;
      return 1;
    },
    AbortSignal,
    location: {
      reload() {
        reloads++;
      },
    },
    fetch: async (url, params) => ({
      ok: true,
      json: async () => {
        if (url.endsWith('/state')) return { generation: 'second' };
        const { key } = JSON.parse(params.body);
        if (key === 'apply') {
          applied++;
          return { restarting: true, generation: 'first' };
        }
        return { target: 'local-v0.51.1', pending: true, blocked };
      },
    }),
  });
  return {
    click: () => button.onclick(),
    cancel: () => controls.programDefer.onclick(),
    poll: () => timer(),
    block: (v) => (blocked = v),
    count: () => [applied, reloads],
  };
}
const tick = () => new Promise((r) => setImmediate(r));
test('Eén klik installeert een beschikbare versie en opent die precies eenmaal', async () => {
  const ui = fixture();
  await tick();
  await ui.click();
  assert.deepEqual(ui.count(), [1, 1]);
});
test('Een klik tijdens de leerronde wacht op vrijgave en kan worden geannuleerd', async () => {
  for (const cancel of [true, false]) {
    const ui = fixture();
    ui.block('Leerronde');
    await tick();
    await ui.click();
    assert.deepEqual(ui.count(), [0, 0]);
    if (cancel) ui.cancel();
    ui.block('');
    ui.poll();
    await tick();
    assert.deepEqual(ui.count(), cancel ? [0, 0] : [1, 1]);
  }
});

test('Een verborgen onderwerp blokkeert updates niet, een actief veld wel', async () => {
  for (const visible of [true, false]) {
    const ui = fixture({ value: 'Luau', getClientRects: () => (visible ? [{}] : []) });
    await tick();
    await ui.click();
    assert.deepEqual(ui.count(), visible ? [0, 0] : [1, 1]);
  }
});
