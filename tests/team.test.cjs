const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('fs'),
  p = require('path');
const team = require('../src/ai/team.cjs'),
  parallel = require('../src/ai/parallel.cjs');
function fixture(t) {
  const dir = fs.mkdtempSync(p.join(require('os').tmpdir(), 'universe-team-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const project = p.join(dir, 'project');
  fs.mkdirSync(project);
  return { dir, project, id: 'test', task: 'Maak een demo' };
}
test('Hybride verdeelt en combineert twee parallelle modules', async (t) => {
  const j = fixture(t);
  parallel.setup(j, 3, false);
  let active = 0,
    peak = 0;
  await parallel.run(
    j,
    async (m, prompt, s, cwd, r, plan, a) => {
      if (!a.stage)
        return JSON.stringify({
          contract: 'API',
          workers: ['Frontend', 'Backend'].map((name) => ({ name, task: name })),
        });
      if (a.stage === 1) {
        peak = Math.max(peak, ++active);
        await new Promise((resolve) => setTimeout(resolve, 30));
        active--;
        return JSON.stringify({ files: [{ path: a.name + '.js', content: '// ' + m }] });
      }
      return 'ok';
    },
    () => {},
    new Map(),
    true,
    true,
  );
  assert.equal(j.state, 'Klaar', j.team.map((a) => a.result).join(' '));
  assert.equal(peak, 2);
  assert.equal(j.team[0].model, 'Gemini');
  for (const [name, model] of [
    ['Frontend', 'Gemini'],
    ['Backend', 'GitHub Copilot'],
  ])
    assert.equal(fs.readFileSync(p.join(j.project, name + '.js'), 'utf8'), '// ' + model);
});
test('Ongeldig pad activeert de volgende dienst', async (t) => {
  const j = fixture(t);
  j.parallel = true;
  const a = { stage: 1, role: 'UI', providers: ['Gemini', 'GitHub Copilot'] };
  await team.work(
    j,
    a,
    '',
    new AbortController().signal,
    j.project,
    false,
    async (m) =>
      JSON.stringify({
        files: [{ path: m === 'Gemini' ? '../evil.js' : 'safe.js', content: 'ok' }],
      }),
    () => {},
  );
  assert.equal(a.model, 'GitHub Copilot');
  assert.ok(!fs.existsSync(p.join(j.dir, 'evil.js')));
});
test('Bestaand project krijgt twee verschillende adviseurs', (t) => {
  const j = fixture(t);
  j.coordinated = true;
  j.team = [{ stage: 0 }];
  require('../src/projects/projects.cjs')({ dir: j.dir, desktop: {} }).plan(
    j,
    '{"plan":"test"}',
    true,
  );
  team.assign(j, true);
  assert.deepEqual(
    j.team.filter((a) => a.stage === 1).map((a) => a.model),
    ['Gemini', 'GitHub Copilot'],
  );
});
