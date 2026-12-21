const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { nativeCodex } = require('../src/core/desktop.cjs');

test('Windows Codex bypasses npm console for nested and hoisted installations', (t) => {
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'codex window '));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const js = path.join(root, 'codex/bin/codex.js');
  assert.equal(nativeCodex(js, 'x64'), null);
  for (const [arch, suffix] of [
    ['x64', 'codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin'],
    ['arm64', 'codex-win32-arm64/vendor/aarch64-pc-windows-msvc/codex'],
  ]) {
    const dir = path.join(root, suffix);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'codex.exe');
    fs.writeFileSync(file, '');
    assert.equal(nativeCodex(js, arch), file);
  }
});
