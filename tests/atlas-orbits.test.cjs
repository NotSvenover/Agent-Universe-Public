const assert = require('node:assert/strict');
const test = require('node:test');
const src = require('node:fs').readFileSync(
  require('node:path').join(__dirname, '../ui/brain/scene.js'),
  'utf8',
);
const rotate = require('node:vm').runInNewContext(
  'const {sin,cos}=Math;' +
    src.slice(src.indexOf('function atlasRotation'), src.indexOf('function transform()')) +
    ';atlasRotation',
);
test('Iedere vorm beweegt in 3D zonder vervorming', () => {
  const poses = new Set();
  for (const shape of ['planet', 'brain', 'body', 'hole', 'galaxy', 'picture']) {
    const m = [];
    for (const t of [0, 1, 7, 30, 125, 3600]) {
      rotate(m, shape, t, -0.18, 0.35);
      for (let i = 0; i < 9; i += 3)
        for (let j = 0; j < 9; j += 3) {
          const dot = m[i] * m[j] + m[i + 1] * m[j + 1] + m[i + 2] * m[j + 2];
          assert.ok(Math.abs(dot - Number(i === j)) < 1e-6);
        }
    }
    poses.add(m.join(','));
  }
  assert.equal(poses.size, 6);
});
test('Planeetring en spiraal draaien om de eigen as en projectie volgt de volledige matrix', () => {
  const project = require('node:vm').runInNewContext(
    src.slice(src.indexOf('function project('), src.indexOf('function knowledgeFraction')) +
      ';project',
    {
      matrix: [1, 0, 0, 0.4, 0.8, 0, 0, 0, 1],
      from: [0, 1, 0],
      to: [0, 1, 0],
      scale: 100,
      t: 1,
      originX: 300,
      originY: 200,
    },
  );
  assert.equal(project(0)[0], 340);
  for (const [name, x, z] of [
    ['galaxy', 0.18, -0.48],
    ['planet', 0.25, -0.17],
  ]) {
    const m = [];
    rotate(m, name, Math.PI / 0.21, 0, 0);
    [x, 1, z].forEach((value, i) =>
      assert.ok(Math.abs(m[i] * x + m[i + 3] + m[i + 6] * z - value) < 1e-6),
    );
  }
});
