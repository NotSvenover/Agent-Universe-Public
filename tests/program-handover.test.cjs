const APP_ROOT = require('../src/core/root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');

// Exercise the real loopback server and child process with a disposable profile.
// The copies never open a browser, contact an AI account or run device sync.
test('Busy, failed and successful updates preserve the original browser session', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-handover-'));
  const file = (name) => path.join(root, name);
  const instance = file('AgentUniverse/universe-instance.json');
  fs.cpSync(path.join(APP_ROOT, 'src'), file('src'), { recursive: true });
  fs.copyFileSync(path.join(APP_ROOT, 'universe.cjs'), file('universe.cjs'));
  const fixture = String.raw`
 require('./src/usage/usage.cjs').create=()=>({check:async()=>({}),active:()=>false,get:()=>({windows:[]})})
 require('./src/core/device-sync.cjs').create=()=>({start(){},state:()=>({busy:require('node:fs').existsSync('sync-busy')})})
 const cp=require('node:child_process'),originalSpawn=cp.spawn
 cp.spawn=(cmd,...args)=>cmd==='explorer.exe'?{unref(){}}:originalSpawn(cmd,...args)
 setInterval(()=>{if(!require('node:fs').existsSync('fixture.running'))process.exit(0)},60).unref()
 setTimeout(()=>process.exit(0),20000).unref()
 `;
  const source = fixture + fs.readFileSync(file('universe.cjs'), 'utf8');
  const write = (name, text = '') => fs.writeFileSync(file(name), text);
  write('universe.cjs', source);
  write('fixture.running');
  fs.mkdirSync(file('AgentUniverse'), { recursive: true });
  const checkpoint = {
    id: require('node:crypto').randomUUID(),
    state: 'Gepauzeerd',
    task: 'test',
    team: [{ state: 'Wacht' }],
    council: { steps: [{ title: 'Test', attempts: 127 }] },
  };
  write('AgentUniverse/missions-v2.json', JSON.stringify([checkpoint]));
  write('VERSIES.md', '## v1.0.0');
  const env = { ...process.env, LOCALAPPDATA: root, GEMINI_API_KEY: '' };
  delete env.UNIVERSE_DATA;
  const proc = spawn(process.execPath, ['universe.cjs'], {
    cwd: root,
    env,
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let err = '';
  proc.stderr.on('data', (s) => (err += String(s).slice(0, 200)));
  async function until(fn) {
    for (let i = 0; i < 100; i++) {
      try {
        const x = await fn();
        if (x) return x;
      } catch {}
      await delay(50);
    }
    assert.fail('Temporary server was not ready. ' + err.slice(0, 320));
  }
  t.after(async () => {
    // The restarted child can still hold its working directory on Windows
    // after it has already removed the instance file. Wait for its exit.
    let replacement;
    if (fs.existsSync(instance)) {
      try {
        replacement = JSON.parse(fs.readFileSync(instance, 'utf8')).pid;
      } catch {}
    }
    const exited = () => {
      if (!Number.isSafeInteger(replacement) || replacement <= 0 || replacement === proc.pid)
        return true;
      try {
        process.kill(replacement, 0);
        return false;
      } catch (err) {
        return err.code === 'ESRCH';
      }
    };
    fs.rmSync(file('fixture.running'), { force: true });
    try {
      await until(() => !fs.existsSync(instance) && proc.exitCode !== null && exited());
    } finally {
      fs.rmSync(root, { recursive: true, force: true, maxRetries: 4 });
    }
  });
  const read = () => JSON.parse(fs.readFileSync(instance, 'utf8'));
  const { pid, url } = await until(read);
  assert.equal(pid, proc.pid);
  const state = async () => await (await fetch(url + '/state')).json();
  const action = (key, id) =>
    fetch(url + '/action', {
      method: 'POST',
      headers: { Origin: new URL(url).origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ op: 'programUpdate', key, id }),
    });
  const before = await state();
  assert.equal(before.appVersion, 'v1.0.0');
  write('VERSIES.md', '## v1.0.1');
  write('sync-busy');
  const pending = await (await action('status')).json();
  assert.equal(pending.pending, true);
  assert.match(pending.blocked, /synchroniseren/);
  assert.equal((await action('apply', pending.target)).status, 400);
  fs.unlinkSync(file('sync-busy'));
  // A replacement that exits before listening should return control to the parent.
  write('universe.cjs', 'process.exit(1)');
  assert.equal((await (await action('apply', pending.target)).json()).restarting, true);
  await until(async () => (await state()).generation === before.generation);
  assert.equal(read().pid, pid);
  write('universe.cjs', source);
  assert.equal((await (await action('apply', pending.target)).json()).restarting, true);
  const after = await until(async () => {
    const updated = await state();
    return updated.appVersion === 'v1.0.1' && updated;
  });
  const restored = JSON.parse(fs.readFileSync(file('AgentUniverse/missions-v2.json'), 'utf8')).find(
    (x) => x.id === checkpoint.id,
  );
  assert.equal(restored.state, 'Gepauzeerd');
  assert.equal(restored.council.steps[0].attempts, 127);
  assert.notEqual(after.generation, before.generation);
  assert.equal(read().url, url);
  assert.notEqual(read().pid, pid);
  assert.equal((await (await action('status')).json()).pending, false);
  write('src/changed.cjs', 'module.exports=true;');
  const local = await (await action('status')).json();
  assert.match(local.target, /^local-code-/);
  assert.equal((await (await action('apply', local.target)).json()).restarting, true);
  await until(async () => {
    const s = await state();
    return s.generation !== after.generation && s.appVersion === after.appVersion;
  });
  assert.equal((await (await action('status')).json()).pending, false);
});
