const test = require('node:test');
const assert = require('node:assert/strict');
const { play, newErrors, stateOf } = require('../src/projects/studio-play.cjs');
const edit =
  '- Current Studio Mode:  Edit\n- Available DataModels:  Edit\n- Focused DataModel in the viewport:  Edit';
const active =
  '- Current Studio Mode:  Play\n- Available DataModels: Edit, Server, Client\n- Focused DataModel in the viewport: Client';

function fixture(options = {}) {
  const calls = [],
    control = new AbortController();
  let playing = options.joined;
  const run = () =>
    play({
      tries: 2,
      wait: async () => {},
      signal: control.signal,
      program: 'only-test',
      phase() {},
      async call(name, args) {
        calls.push([name, args]);
        if (name === 'get_studio_state')
          return playing
            ? options.loading
              ? 'Current Studio Mode: Play\nAvailable DataModels: Server'
              : active
            : edit;
        if (name === 'get_console_output')
          return playing ? 'ServerScriptService.Demo:5: attempt to index nil' : '';
        if (name === 'start_stop_play') {
          if (args.is_start && options.failedStart) throw Error('refused');
          playing = args.is_start;
          if (playing && options.abort) control.abort();
          return 'ok';
        }
        if (name === 'execute_luau') {
          assert.equal(args.datamodel_type, 'Client');
          assert.equal(args.code, 'only-test');
          if (options.fail) throw Error('bad test');
          return 'pass';
        }
        throw Error('unexpected');
      },
    });
  return {
    run,
    steps: () => calls.filter(([k]) => k === 'start_stop_play').map(([, args]) => args.is_start),
    playing: () => playing,
  };
}
test('An isolated Studio run checks new errors and returns to Edit', async () => {
  assert.equal(stateOf(edit).edit, true);
  const s = fixture();
  const out = await s.run();
  assert.equal(out.output, 'pass');
  assert.match(out.errors[0], /Demo/);
  assert.deepEqual(s.steps(), [true, false]);
  assert.equal(s.playing(), false);
});
test('Owned Play sessions are closed on signal, unready client or failed probe', async () => {
  for (const options of [{ abort: true }, { fail: true }, { loading: true }]) {
    const s = fixture(options);
    await assert.rejects(s.run());
    assert.deepEqual(s.steps(), [true, false]);
    assert.equal(s.playing(), false);
  }
});
test('An existing or unconfirmed Play session cannot be stopped', async () => {
  const existing = fixture({ joined: true });
  await assert.rejects(existing.run(), /bestaande/);
  assert.deepEqual(existing.steps(), []);
  assert.equal(existing.playing(), true);
  const failed = fixture({ failedStart: true });
  await assert.rejects(failed.run(), /refused/);
  assert.deepEqual(failed.steps(), [true]);
});
test('Only new relevant errors can leave the log', () => {
  const old = 'ServerScriptService.X:20: old failure';
  const after = [
    old,
    'password = "abcdefgh1234" ServerScriptService.X:3: syntax error',
    'nice game',
    'ServerScriptService.X:42: attempt to call nil',
  ].join('\n');
  assert.deepEqual(newErrors(old, after, ['ServerScriptService.X']), [
    'ServerScriptService.X:42: attempt to call nil',
  ]);
});

test('a repeated error during the new Play run must not become a pass', () => {
  const line = 'ServerScriptService.Demo:40: attempt to index nil';
  assert.deepEqual(newErrors(line, line + '\n' + line), [line]);
  assert.deepEqual(newErrors('12:00:00.000 ' + line, '12:00:01.000 ' + line), [line]);
});

test('replaced identical logs keep the Luau error and locate a client stack without player names', () => {
  const script = 'ServerScriptService.Demo:23: Expected end';
  const error =
    'BadSignal is not a valid member of TextButton "Players.SomePlayer.PlayerGui.Panel"';
  const log = [
    script,
    error,
    'Stack Begin',
    "Script 'Players.SomePlayer.PlayerScripts.Menu', Line 18",
    'Stack End',
  ].join('\n');
  const issues = newErrors(log, log, [
    'ServerScriptService.Demo',
    'StarterPlayer.StarterPlayerScripts.Menu',
  ]);
  assert.equal(issues.length, 2);
  assert.equal(issues[0], script);
  assert.match(issues[1], /BadSignal.*Menu.*Line 18/);
  assert.doesNotMatch(issues[1], /SomePlayer/);
  assert.deepEqual(newErrors('', log, ['ServerScriptService.Other']), []);
});
