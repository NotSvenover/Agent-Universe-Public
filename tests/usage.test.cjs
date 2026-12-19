const test = require('node:test'),
  assert = require('node:assert/strict');
const usage = require('../src/usage/usage.cjs');
const win = (usedPercent = 3, windowDurationMins = 10080) => ({
  usedPercent,
  windowDurationMins,
  resetsAt: Math.floor(Date.now() / 1000) + 3600,
});
const read = (primary, secondary = null, extra = {}) =>
  usage.parse(
    {
      ordinaryUsageAllowed: true,
      rateLimitsByLimitId: { codex: { primary, secondary, ...extra } },
    },
    5,
  );
test('Codex kan alleen een weeklimiet of alleen een korte limiet melden', () => {
  const single = read(win());
  assert.equal(single.remaining, 97);
  assert.equal(single.hold, false);
  assert.equal(single.windows.length, 1);
  assert.equal(read(null, win(65, 300)).remaining, 35);
  assert.equal(usage.parse({ rateLimits: { primary: win(8) } }, 5).remaining, 92);
});
test('Het krapste venster, de reserve en een blokkade van Codex blijven gelden', () => {
  assert.equal(read(win(70), win(90, 300)).hold, true);
  assert.equal(read(win(70), win(90, 300)).hard, false);
  assert.equal(read(win(95), win(30, 300)).hard, true);
  assert.equal(read(win(4), null, { spendControlReached: true }).hard, true);
  assert.equal(
    usage.parse({ ordinaryUsageAllowed: false, rateLimits: { primary: win() } }, 5).hard,
    true,
  );
});
test('Lege, verlopen en ongeldige Codex-metingen stoppen veilig', async (t) => {
  for (const bad of [{}, win(150), win(-1), win(NaN), { ...win(), resetsAt: 2 }])
    assert.throws(() => read(win(1), bad));
  assert.throws(() => read(null, null));
  let n = 0;
  const fs = require('node:fs'),
    dir = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'usage-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const meter = usage.create(
    dir,
    () => {},
    async () => (++n === 1 ? {} : { rateLimits: { primary: win() } }),
  );
  assert.equal((await meter.check()).hard, true);
  assert.equal((await meter.check()).hold, false);
});
