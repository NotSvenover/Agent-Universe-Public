const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const check = require('../src/core/desktop-lock.cjs');

for (const [label, age, code, reused, blocked] of [
  ['previous boot, protected PID', 60000, 'EPERM', false, false],
  ['protected PID this boot', 0, 'EPERM', false, true],
  ['running worker', 0, '', false, true],
  ['reused PID', 0, '', true, false],
  ['worker exited', 0, 'ESRCH', false, false],
]) {
  test(label, (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-lock-'));
    const file = path.join(dir, 'desktop-running.json');
    t.after(() => {
      fs.rmSync(file, { force: true });
      fs.rmdirSync(dir);
    });
    fs.writeFileSync(file, JSON.stringify({ pid: 1704 }));
    const attempt = () =>
      check(
        file,
        Date.now() + age - 10000,
        (pid, signal) => {
          assert.equal(signal, 0);
          if (code) throw Object.assign(Error(), { code });
        },
        () => reused,
      );
    if (blocked) assert.throws(attempt, /al actief/);
    else attempt();
    assert.equal(fs.existsSync(file), blocked);
  });
}
