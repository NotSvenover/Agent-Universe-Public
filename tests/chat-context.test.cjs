const test = require('node:test');
const assert = require('node:assert/strict');
const { inventory, rank } = require('../src/projects/self-plan.cjs');
const { context } = require('../src/ai/self-work.cjs');
const files = inventory();
for (const [title, anchor] of [
  ['COMPLETE VISUAL REDESIGN', '#dialog'],
  ['CONVERSATION SIDEBAR', 'function sidebar('],
  ['MESSAGE COMPOSER', "$('#composer').onsubmit"],
  ['RESPONSE QUALITY AND PRESENTATION', 'function chatRender('],
  ['REDESIGN THE AGENT OVERVIEW', 'function flow('],
]) {
  test(title + ' supplies the real interface for compact and full prompts', () => {
    const part = { title, goal: 'Project settings, model selection, design, memory and AI agents' };
    const names = rank(part, files);
    assert.deepEqual(names.slice(0, 3).sort(), [
      'ui/app/app.css',
      'ui/app/app.js',
      'ui/app/index.html',
    ]);
    for (const compact of [false, true]) {
      const { body } = context(files, names, part, [], compact);
      assert.ok(body.includes(anchor), title);
    }
  });
}
test('An explicit file and line request still overrides automatic UI hints', () => {
  const part = { title: 'MESSAGE COMPOSER', goal: 'Inspect src/chat/chat.cjs' };
  const names = rank(part, files);
  assert.equal(names[0], 'src/chat/chat.cjs');
  const path = 'ui/app/app.js';
  const { shown } = context(files, [path], part, [{ path, line: 1 }], true);
  assert.ok(shown.get(path).has(1));
});

test('Preview approval prevents promotion for a split multi-line request', () => {
  const { previewOnly } = require('../src/ai/self-work.cjs');
  assert.ok(
    previewOnly(
      'Do not overwrite the stable installation or publish the\nnew major release until the user has reviewed the preview\nand approved the transition.',
    ),
  );
  assert.ok(!previewOnly('Repair the preview button and save the update.'));
  assert.ok(!previewOnly(undefined));
});

test('Staged interface probes check HTML and CSS without a dummy import and still fail on regressions', async (t) => {
  const fs = require('node:fs'),
    path = require('node:path');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ui-check-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const check = require('../src/projects/self-check.cjs');
  fs.mkdirSync(path.join(root, 'tests'));
  fs.mkdirSync(path.join(root, 'ui'));
  fs.writeFileSync(path.join(root, 'ui', 'index.html'), '<form id="composer"></form>');
  fs.writeFileSync(path.join(root, 'ui', 'app.css'), '#composer { display: flex }');
  const run = (probe) => check.runTests(root, new AbortController().signal, probe);
  const probe = [
    "const fs=require('node:fs'),assert=require('node:assert/strict');",
    "require('node:test')('composer',()=>{",
    "assert.match(fs.readFileSync('ui/index.html','utf8'), /<form id=.composer./);",
    "assert.match(fs.readFileSync('ui/app.css','utf8'), /#composer \\{ display: flex/);",
    '});',
  ].join('\n');
  assert.equal(await run(probe), 1);
  const joined =
    "const path=require('node:path'); const root=path.resolve(__dirname,'..');\n" +
    probe.replace(/'ui\/([^']+)'/g, "path.join(root,'ui/$1')");
  assert.equal(await run(joined), 1);
  assert.equal(await run(joined.replaceAll("root,'ui/", "__dirname,'..','ui/")), 1);
  await assert.rejects(run(joined.replaceAll("root,'ui/", "root,'../ui/")), /Supply a real/);
  await assert.rejects(run(joined.replaceAll("root,'ui/", "unknown,'ui/")), /Supply a real/);
  await assert.rejects(run(joined + "require('node:child_process')"), /Supply a real/);
  fs.writeFileSync(path.join(root, 'ui', 'app.css'), '#composer { display: none }');
  await assert.rejects(run(probe), /AssertionError|did not match|display/);
  await assert.rejects(run(probe + "require('node:child_process')"), /Supply a real/);
  await assert.rejects(run(probe.replaceAll('ui/', 'ui/../')), /Supply a real/);
  await assert.rejects(run(probe.replaceAll('ui/', 'ui/none/')), /Supply a real/);
});

test('Preview tasks give the writer and reviewer one group, keeping the other group pending', async (t) => {
  const fs = require('node:fs'),
    path = require('node:path');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ui-focus-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const j = {
    id: require('node:crypto').randomUUID(),
    team: [{}],
    withoutCodex: true,
    task: 'Alleen een preview\n1. MESSAGE COMPOSER\n- Display control\n- Test input\n- Align icons\n- Dark colors\n- FollowupZZ\n2. OTHER SECTION\n- SeparateZZ',
    council: {
      steps: [
        {
          title: 'MESSAGE COMPOSER',
          attempts: 4,
          unproductive: 4,
          state: 'Open',
          focusIndex: 0,
          chapterFirst: true,
          reason:
            'Supply a real node:test assertion importing a source module. No shell, external services or skip.',
        },
        {
          title: 'OTHER SECTION',
          attempts: 4,
          state: 'Getest',
          evidence: { 0: { assertion: 'prior' } },
        },
      ],
    },
  };
  t.mock.method(require('../src/projects/self-check.cjs'), 'runTests', async () => 1);
  const prompts = [];
  const run = () =>
    require('../src/ai/self-work.cjs').run({
      j,
      dir,
      models: ['Gemini'],
      signal: new AbortController().signal,
      allowed: () => true,
      save() {},
      ask: async (m, p) => {
        prompts.push(p);
        return p.startsWith('Independent')
          ? '{"safe":false,"verified":false,"missing":"no evidence"}'
          : '{"edits":[],"remaining":"","test":"probe"}';
      },
    });
  await assert.rejects(run(), /onderdelen bewezen/);
  assert.equal(prompts.length, 2);
  for (const p of prompts) {
    assert.match(p, /Display control/);
    assert.doesNotMatch(p, /FollowupZZ|SeparateZZ/);
  }
  await assert.rejects(run(), /onderdelen bewezen/);
  assert.equal(prompts.length, 2);
  assert.equal(j.council.steps[1].evidence[0].assertion, 'prior');
});
