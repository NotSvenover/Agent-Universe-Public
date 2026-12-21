const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = require('../src/core/root.cjs');
const page = require('../src/core/page.cjs');

test('The local page assembles all UI modules in dependency order', () => {
  const html = page.render();
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 14);
  const intent = scripts.findIndex(([, s]) => s.includes('window.projectEdit = projectEdit'));
  const chat = scripts.findIndex(([, s]) => s.includes('function wantsChanges('));
  assert.ok(intent >= 0 && chat > intent);
  const markup = scripts.findIndex(([,s])=>s.includes('function chatMarkup('));
  const controls = scripts.findIndex(([,s])=>s.includes('window.chat2 ='));
  assert.ok(markup >= 0 && markup < chat && controls > chat);
  assert.match(html, /#cxGrip/);
  const context = { window: {} };
  vm.runInNewContext(scripts[intent][1], context);
  assert.equal(context.window.projectEdit('Maak een scherm dat niet flitst.'), true);
  assert.equal(context.window.projectEdit('Hoe maak ik dat scherm?'), false);
  assert.equal((html.match(/id="rbDirect"/g) || []).length, 1);
  assert.equal((html.match(/id="rbWindow"/g) || []).length, 1);
  assert.equal((html.match(/id="uvStart"/g) || []).length, 1);
  for (const [, body] of scripts) new vm.Script(body);
  const launch = html.match(/<template id="uvLaunchTemplate">([\s\S]*?)<\/template>/);
  assert.ok(launch);
  assert.match(launch[1], /id="uvLaunch"/);
  assert.equal((launch[1].match(/<style>/g) || []).length, 1);
  assert.equal((html.replace(launch[0], '').match(/<style>/g) || []).length, 10);
  assert.match(html, /id="rbActive"/);
  assert.match(html, /id="rbConnect"/);
  assert.match(html, /id="rbChecks"/);
  assert.match(html, /studioReports\(t\)/);
  assert.doesNotMatch(html, /id="rb(?:Model|Plan|Task|Tool)"/);
  assert.equal((html.match(/id="programDialog"/g) || []).length, 1);
  const geometry = html.match(/id="cortex">([^<]+)<\/script>/)[1];
  assert.ok(atob(geometry).length > 60000);
  assert.ok(html.includes('id="amBrainTotal"'));
  assert.ok(!html.includes("nav('missions'") && !html.includes('amReturn'));
  assert.ok(!html.match(/<!-- (scripts|panels|styles) -->/));
});
test('The editor discovers current project files from the app root, excluding private data', async () => {
  const names = [...require('../src/projects/self-plan.cjs').inventory().keys()];
  for (const key of [
    'ui/brain/scene.js',
    'ui/app/app.css',
    'ui/app/index.html',
    'src/core/server.cjs',
    'src/ai/routing.cjs',
  ]) {
    assert.ok(names.includes(key), key);
  }
  for (const name of names) {
    assert.doesNotMatch(name, /(^|\/)(local-backups|node_modules|\.git|\.env)(\/|$)/);
    assert.ok(fs.statSync(path.join(root, name)).isFile());
  }
});

test('Universe edits use chat with no detached editor or legacy API', () => {
  const html = page.render();
  assert.doesNotMatch(html, /openWorkshop|id="work"|requestPatch|pickCoder|Lokaal programmeren/);
  const server = fs.readFileSync(path.join(root, 'src/core/server.cjs'), 'utf8');
  assert.doesNotMatch(server, /workshop\.cjs|\['sources', 'propose', 'apply'\]/);
  const { resolveFor } = require('../src/projects/self-edit.cjs');
  for (const standalone of [true, false]) {
    assert.equal(
      resolveFor({ standalone }, '/universe verbeter de modellen'),
      'verbeter de modellen',
    );
    assert.equal(resolveFor({ standalone, studio: true }, '/universe verbeter de modellen'), '');
  }
});
