const test = require('node:test');
const assert = require('node:assert/strict');
const { request, build, discover } = require('../src/projects/studio-checks.cjs');
const paths = ['ServerScriptService.Demo', 'StarterPlayer.StarterPlayerScripts.Hud'];
const event = {
  name: 'Speler springt',
  kind: 'event',
  path: 'ReplicatedStorage.States',
  stand: 'Workspace.Start',
  send: { path: 'ReplicatedStorage.Input', args: ['Jump', true] },
  rules: [{ field: 'player.jumps', atLeast: 1 }],
  seconds: 2,
  minSeconds: 0.2,
};
const source = { name: 'Verstuurt sprong', kind: 'source', action: 'Jump' };
const setup = (...checks) => request({ paths, checks });

test('named player interfaces are discovered and kept as observable runtime checks', () => {
  const text =
    'local hud = Instance.new("ScreenGui")\nhud.Name = "Mijn HUD"\nhud.Parent=player.PlayerGui';
  const controls = discover([{ text }, { text }]);
  assert.equal(controls.length, 1);
  assert.equal(controls[0].path, 'PlayerGui.Mijn HUD');
  const report = build(controls, []).summarize({ output: 'UV_CHECKS=[true,false]', errors: [] });
  assert.deepEqual(
    report.map((c) => c.pass),
    [true, false, true],
  );
});
test('a session observes input in the test player, not in edit, and static checks cannot replace live ones', () => {
  const plan = setup(source, event);
  const text = 'action:FireServer("Jump")';
  const first = build(plan.checks, [{ text: '-- ' + text }]);
  const next = build(plan.checks, [{ text }]);
  assert.equal(first.program, next.program);
  assert.match(next.program, /IsStudio.*IsClient.*IsRunning/);
  assert.doesNotMatch(next.program, /__CASES__|\.Source|loadstring/);
  assert.deepEqual(
    first
      .summarize({ output: 'UV_CHECKS=[true,false] UV_OFFSETS=[-1,15]', errors: [] })
      .map((c) => c.pass),
    [false, true, false, true],
  );
  assert.deepEqual(
    next
      .summarize({ output: 'UV_CHECKS=[true,true] UV_OFFSETS=[-1,4]', errors: ['error'] })
      .map((c) => c.pass),
    [true, true, true, false],
  );
  assert.throws(() => next.summarize({ output: 'ok', errors: [] }));
  assert.throws(() => next.summarize({ output: 'UV_CHECKS=[true]', errors: [] }));
});
test('cap scripts, player time, event inputs and remote paths', () => {
  assert.equal(request(), null);
  for (const paths of [[], ['game.Parent'], ['Workspace...'], ['Workspace.X()']])
    assert.throws(() => request({ paths, checks: [] }));
  for (const change of [
    { kind: 'luau' },
    { stand: 'Workspace.floor[2]' },
    { rules: [{}] },
    { path: 'ServerStorage.Debug' },
    { send: { path: event.send.path, args: ['BuyItem'] } },
    { send: { path: event.send.path, args: ['Jump', {}] } },
  ])
    assert.throws(() => setup({ ...event, ...change }));
  assert.throws(() => setup(...Array(4).fill({ ...event, seconds: 7 })));
  assert.throws(() => setup(...Array(13).fill(source)));
});
test('embedded labels remain data in a double-quoted JSON literal', () => {
  const text = '") print(123) -- $&';
  const button = { kind: 'button', name: 'Uitvoeren', path: 'PlayerGui.HUD', text, code: 'bad()' };
  const { program } = build(setup(button).checks, []);
  assert.doesNotMatch(program, /bad\(\)/);
  const literal = program.match(/local cases = json:JSONDecode\((.+)\)/)[1];
  assert.equal(JSON.parse(JSON.parse(literal))[1].text, text);
});

test('a remote state cannot make a rejected player move pass, even on a moving platform', () => {
  const plan = build(setup(event).checks, []);
  assert.match(plan.program, /anchor\.CFrame \* offset/);
  assert.match(plan.program, /anchor\.Size\.Y\/2/);
  assert.match(plan.program, /body\.AssemblyLinearVelocity = anchor\.AssemblyLinearVelocity/);
  assert.equal(plan.program.match(/:PivotTo\(/g).length, 1);
  assert.ok(plan.program.indexOf('if offsets[i] > 40') < plan.program.indexOf('input:FireServer'));
  const at = (distances) =>
    plan.summarize({ output: 'UV_CHECKS=[true,true] UV_OFFSETS=' + distances, errors: [] })[1];
  assert.equal(at('[-1,11]').pass, true);
  assert.equal(at('[-1,178]').pass, false);
  assert.match(at('[-1,178]').detail, /17,8 studs/);
  assert.equal(at('[-1,-1]').positionCheck, true);
  assert.throws(() => at('[-1]'), /positiecontrole/);
  assert.throws(() => at('[-1,-99]'), /positiecontrole/);
  assert.throws(() => at(''), /positiecontrole/);
});
