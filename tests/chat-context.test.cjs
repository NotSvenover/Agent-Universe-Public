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
  assert.ok(previewOnly('Do not overwrite the stable installation or publish the\nnew major release until the user has reviewed the preview\nand approved the transition.'));
  assert.ok(!previewOnly('Repair the preview button and save the update.'));
  assert.ok(!previewOnly(undefined));
});
