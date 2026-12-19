const APP_ROOT = require('../src/core/root.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { spawn } = require('node:child_process'),
  { once } = require('node:events');
const { createInterface } = require('node:readline');
const { randomUUID } = require('node:crypto');
async function fixture(t, daily = false) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'universe-http-'));
  // The fixture uses no account, quota or GPU. It writes only to a unique, temporary project.
  const script = String.raw`
 const usage=require('./src/usage/usage.cjs'),createMeter=usage.create
 const today=process.env.MOCK_BUDGET==='1'
 const end=Math.floor(Date.now()/1000)+604800
 usage.create=(dir,notify)=>createMeter(dir,notify,async()=>today?{rateLimits:{primary:{usedPercent:14,windowDurationMins:10080,resetsAt:end}}}:{})
 const f=require('./src/ai/fleet.cjs')
 f.create=({dir,meter})=>({prefs:f.createPreferences(dir),status:async(a,b,j)=>{
  const quota=await meter.check(1000,j)
  return {models:[...(!quota.hold?['gpt-6.1-sol']:[]),'Qwen 3 4B','Gemma 3 4B'],families:[],quota}
 },invalidate(){}})
 if(today){
  const cp=require('node:child_process'),{PassThrough}=require('node:stream'),{EventEmitter}=require('node:events')
  cp.spawn=(exe,args)=>{
   if(!args.includes('gpt-6.1-sol'))throw Error('Geen extern proces toegestaan in deze test.')
   const c=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough()})
   c.stdin.resume()
   setImmediate(()=>{
    c.stdout.end(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'Voorbeeld van het gezamenlijke eindantwoord.'}})+'\n')
    c.stderr.end()
    c.emit('close',0)
   })
   return c
  }
 }
 require('./src/ai/local-ai.cjs').generate=async(model,input,signal,plan)=>{
  if(input.includes('vier verdiepingen')&&input.includes('Klaverhorst'))return 'De toren heeft vier verdiepingen.'
  if(plan==='brief')return 'Dit tijdelijke advies wordt niet opgeslagen.'
  if(plan==='patch')return JSON.stringify({find:'',replace:'score = 7\n'})
  return 'De standaardkleur voor dit logo is paars.'
 }
 require('./universe.cjs')
 `;
  const proc = spawn(process.execPath, ['-e', script], {
    cwd: APP_ROOT,
    env: { ...process.env, GEMINI_API_KEY: '', UNIVERSE_DATA: dir, MOCK_BUDGET: daily ? '1' : '' },
    windowsHide: true,
  });
  let err = '';
  proc.stderr.on('data', (b) => (err += String(b).slice(-200)));
  t.after(async () => {
    if (proc.exitCode === null && proc.signalCode === null) {
      const exited = once(proc, 'exit');
      proc.kill();
      await exited;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const [url] = await Promise.race([
    once(createInterface({ input: proc.stdout }), 'line'),
    once(proc, 'exit').then(() => {
      throw Error('Server vroeg gestopt ' + err);
    }),
  ]);
  const origin = new URL(url).origin;
  const action = async (data, code = 200) => {
    const response = await fetch(url + '/action', {
      method: 'POST',
      headers: { Origin: origin },
      body: JSON.stringify(data),
    });
    const value = await response.json();
    assert.equal(response.status, code, code === 200 ? String(value) : 'Onverwachte reactie');
    return value;
  };
  const get = async (name) => (await fetch(url + '/' + name)).json();
  return { url, get, action, dir };
}
test(
  'Losse chats blijven gescheiden en maken geen projectmap of schrijfopdracht aan',
  { timeout: 15000 },
  async (t) => {
    const { action, get, dir } = await fixture(t);
    const first = await action({ op: 'newChat' }),
      second = await action({ op: 'newChat' });
    const q = 'Welke kleur past bij een eenvoudig logo?';
    const m = await action({ op: 'chat', id: first, task: q });
    for (let i = 0; i < 80 && (await get('state')).busy.length; i++)
      await new Promise((r) => setTimeout(r, 20));
    const state = await get('state');
    assert.equal(state.jobs.find((j) => j.id === first).title, q);
    assert.equal(state.jobs.find((j) => j.id === second).title, 'Nieuwe chat');
    assert.equal(state.jobs[0].state, 'Klaar');
    assert.equal(state.jobs[0].standalone, true);
    assert.equal(state.jobs[0].explicitAsk, true);
    assert.ok(state.jobs.every((j) => j.project == null));
    assert.equal(fs.existsSync(path.join(dir, 'Projecten', first)), false);
    assert.ok(!JSON.stringify((await get('atlas')).rows).includes(q));
    const chat = require('../src/chat/chat.cjs');
    const follow = chat.follow(state.jobs, m, 'En wat lichter?', false, dir);
    assert.ok(chat.prompt(state.jobs, follow).includes(q));
    assert.ok(
      !chat
        .prompt(state.jobs, chat.follow(state.jobs, second, 'En wat lichter?', false, dir))
        .includes(q),
    );
    await action({ op: 'chat', id: m, task: 'Wijzig het bestand.', build: true }, 400);
    await action({ op: 'chat', id: m, task: 'Open bestand.', selection: ['index.html'] }, 400);
    await action({ op: 'enqueue', id: first, items: ['Een projecttaak'] }, 400);
    await action({ op: 'rename', id: first, task: 'Losse ideeën' });
    await action({ op: 'trash', id: first });
    assert.equal((await get('state')).jobs.length, 1);
    await action({ op: 'restore', id: first });
    assert.equal((await get('state')).jobs.find((j) => j.id === first).title, 'Losse ideeën');
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(dir, 'missions.json'))).filter((j) => j.standalone)
        .length,
      3,
    );
  },
);
test(
  'Een direct bewaarde herinnering komt in het model van de volgende losse chatvraag terecht',
  { timeout: 15000 },
  async (t) => {
    const { action, get } = await fixture(t);
    const id = await action({ op: 'newChat' });
    const fact = await action({
      op: 'atlas',
      id,
      task: 'Klaverhorst is een toren met vier verdiepingen.',
      memory: { action: 'add', type: 'Feit' },
    });
    const turn = await action({
      op: 'chat',
      id,
      task: 'Hoeveel verdiepingen heeft de toren Klaverhorst?',
    });
    for (let i = 0; i < 80 && (await get('state')).busy.length; i++)
      await new Promise((r) => setTimeout(r, 20));
    const answer = (await get('state')).jobs.find((j) => j.id === turn);
    assert.equal(answer.state, 'Klaar');
    assert.ok(answer.team.some((a) => a.result === 'De toren heeft vier verdiepingen.'));
    assert.ok((await get('atlas')).links.some((l) => l.turn === turn && l.from.includes(fact)));
  },
);
test(
  'Ongewijzigde projectlijst kost geen herhaalde chatdownload en reageert direct op wijzigingen',
  { timeout: 15000 },
  async (t) => {
    const { url, action } = await fixture(t);
    const poll = async (tag) =>
      fetch(url + '/state', { headers: tag ? { 'If-None-Match': tag } : {} });
    let res = await poll(),
      tag = res.headers.get('etag');
    assert.ok(tag);
    assert.equal((await res.json()).jobs.length, 0);
    const same = await poll(tag);
    assert.equal(same.status, 304);
    assert.equal(await same.text(), '');
    const id = await action({ op: 'create', task: 'Test ' + randomUUID() });
    for (const params of [
      null,
      { op: 'strategy', items: { access: 'read' } },
      { op: 'rename', task: 'Nieuwe naam' },
      {
        op: 'atlas',
        memory: { action: 'add', type: 'Feit' },
        task: 'De ondertiteling staat bovenaan.',
      },
      { op: 'trash' },
      { op: 'restore' },
    ]) {
      if (params) await action({ ...params, id });
      res = await poll(tag);
      assert.equal(res.status, 200);
      assert.notEqual(res.headers.get('etag'), tag);
      tag = res.headers.get('etag');
      const s = await res.json();
      if (params?.op === 'strategy') assert.equal(s.crew[id].access, 'read');
      if (params?.op === 'rename') assert.equal(s.jobs[0].title, 'Nieuwe naam');
      if (params?.op === 'trash') assert.equal(s.jobs.length, 0);
      if (params?.op === 'restore') assert.equal(s.jobs[0].title, 'Nieuwe naam');
    }
  },
);
test(
  'Eerst interview, dan gezamenlijk antwoord zonder Codex en alleen het kernpunt voor het project',
  { timeout: 15000 },
  async (t) => {
    const { get, action } = await fixture(t);
    const id = await action({ op: 'create', task: 'Logo' });
    const turn = await action({ op: 'chat', id, task: 'fix dit', build: false });
    const pending = (await get('state')).jobs[0];
    assert.equal(pending.state, 'Wacht op jou');
    assert.ok(!pending.clock?.since);
    assert.equal((await get('totals')).total, 0);
    assert.deepEqual((await get('atlas')).rows, []);
    await action({ op: 'respond', id: turn, items: { subject: 'Logo' } }, 400);
    const items = {
      subject: 'Het logo',
      result: 'Welk paars past hier?',
      intent: 'Alleen advies geven',
    };
    await action({ op: 'respond', id: turn, items });
    for (let i = 0; i < 60 && (await get('state')).busy.length; i++)
      await new Promise((r) => setTimeout(r, 20));
    const ready = (await get('state')).jobs[0];
    assert.equal(ready.state, 'Klaar');
    assert.equal(ready.clock.since, undefined);
    assert.ok(ready.clock.active >= 0);
    assert.equal(ready.team.length, 2);
    assert.equal(ready.team.at(-1).sources.length, 1);
    assert.deepEqual(
      (await get('atlas')).rows.map((r) => r.text),
      ['De standaardkleur voor dit logo is paars.'],
    );
    await action({ op: 'respond', id: turn, items }, 400);
  },
);
test(
  'De chat mag precies één keer boven de daggrens. De volgende opdracht blijft bij andere modellen.',
  { timeout: 17000 },
  async (t) => {
    const { action, get } = await fixture(t, true);
    const project = await action({ op: 'create', task: 'Budget' });
    const q = await get('usage');
    assert.equal(q.daily.used, 14);
    assert.equal(q.hold, true);
    let id = project;
    const message = (extra) => ({
      op: 'chat',
      id,
      task: 'Welke kleur heeft een sappige mandarijn?',
      intent: 'ask',
      ...extra,
    });
    await action(message({ codexOnce: '2020-01-01' }), 400);
    for (const allow of [false, true, false]) {
      id = await action(message(allow ? { codexOnce: q.daily.day } : {}));
      for (let i = 0; i < 100 && (await get('state')).busy.length; i++)
        await new Promise((r) => setTimeout(r, 20));
      const job = (await get('state')).jobs.find((j) => j.id === id);
      assert.equal(job.state, 'Klaar');
      assert.equal(
        job.team.some((a) => a.model.startsWith('gpt-')),
        allow,
      );
      assert.equal(job.team.at(-1).model === 'gpt-6.1-sol', allow);
      assert.equal(job.codexOnce, undefined);
      assert.ok((await get('usage')).hold);
    }
  },
);
