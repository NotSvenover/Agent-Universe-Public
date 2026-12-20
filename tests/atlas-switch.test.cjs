const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../ui/brain/scene.js'), 'utf8');

test('Switching reuses layouts without modifying the brain and refreshes changed territories', () => {
  const part = (a, b) => source.slice(source.indexOf(a), source.indexOf(b, source.indexOf(a) + 1));
  const run = vm.runInNewContext(`
    const {sin,cos,min,max,sqrt,pow,abs}=Math,tau=2*Math.PI,total=600,n=1200;
    const core=new Float32Array(n*3);
    const records=Array.from({length:500},(_,pos)=>({pos,group:{id:String(pos%4)}}));
    ${part('let seed =', 'const reduced')}
    ${part('function forms(', 'const rgb =')}
    ${part('function regionCut(', 'function territories(')}
    ${part('const layouts =', 'function prepareLayouts(')}
    ({fitShape,core,layouts,records})
  `);
  assert.equal(run.fitShape('brain'), run.core);
  for (const name of ['galaxy', 'body', 'planet', 'hole']) {
    const mesh = run.fitShape(name);
    assert.ok(mesh.every(Number.isFinite));
    assert.ok(mesh.some((v) => v !== 0));
    assert.equal(run.fitShape(name), mesh);
  }
  assert.equal(run.layouts.size, 4);
  assert.ok(run.core.every((v) => v === 0));
  const prior = run.fitShape('planet');
  run.records.push({ pos: 500, group: { id: 'new' } });
  run.layouts.clear();
  assert.notEqual(prior, run.fitShape('planet'));
  assert.ok(
    run
      .fitShape('planet')
      .slice(1500, 1503)
      .some((v) => v !== 0),
  );
});

test('Names retain their side and slide before switching sides', () => {
  const slots = vm.runInNewContext(
    source.slice(source.indexOf('function* labelSlots'), source.indexOf('function tag(')) +
      ';labelSlots',
  );
  const prior = { side: -1, dy: 21, gap: 21, short: false };
  const choices = [...slots(prior, 1, 21)];
  assert.deepEqual({ ...choices[0] }, prior);
  assert.equal(choices[1].side, -1);
  assert.equal(Math.abs(choices[1].dy - prior.dy), 4);
  assert.ok(choices.some((s) => s.side === 1));
});
