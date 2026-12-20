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
 const roblox=require('./src/projects/roblox.cjs'), makeStudio=roblox.create
 let actionCount=0,proposals=0,playing=false, demoScript='local active = false\nreturn active',scriptEdits=0
 roblox.create=(options)=>makeStudio({...options,models:()=>[],connect:async()=>({
   alive:()=>true,close(){},
   tools:['search_game_tree','execute_luau','get_studio_state','get_console_output','start_stop_play','script_read','multi_edit'].map(name=>({name,inputSchema:{properties:{
     studio_id:{},max_depth:{},head_limit:{},code:{},datamodel_type:{},instance_type:{},target_file:{},should_read_entire_file:{},file_path:{},edits:{},is_start:{}
   }}})),
   async call(name,args){
     if(name==='list_roblox_studios')return {structuredContent:[{id:'one',name:'Sample place',mode:playing?'Play':'Edit'}]}
     if(args.studio_id!=='one')throw Error('Incorrect window')
     const text=s=>({content:[{type:'text',text:s}]})
     if(name==='get_studio_state')return text(playing?'Current Studio Mode: Play\nAvailable DataModels: Server, Client':'Current Studio Mode: Edit\nAvailable DataModels: Edit')
     if(name==='get_console_output')return text(playing&&demoScript.includes('false')?'ServerScriptService.Demo:1: Script error: disabled':'')
     if(name==='start_stop_play'){
       if(playing===args.is_start)throw Error('wrong mode')
       playing=args.is_start
       return text('ok')
     }
     if(name==='search_game_tree'&&args.instance_type)return text(JSON.stringify([{fullPath:'ServerScriptService.Demo',className:'Script'}]))
     if(name==='script_read'&&args.target_file==='ServerScriptService.Demo')return text(demoScript.split('\n').map((l,i)=>' '+(i+1)+'→'+l).join('\n'))
     if(name==='multi_edit'){
       if(playing||args.file_path!=='ServerScriptService.Demo'||args.edits[0].old_string!==demoScript||scriptEdits++)throw Error('unsafe edit')
       demoScript=args.edits[0].new_string
       return text('script changed')
     }
     if(name==='execute_luau'&&playing&&args.datamodel_type==='Client'&&args.code.includes('UV_CHECKS='))return text('UV_CHECKS=[true]')
     if(name==='search_game_tree')return {content:[{type:'text',text:'Workspace.TestSpawn • plaats '+actionCount}]}
     if(name==='execute_luau'){
       actionCount++
       if(args.code==='return 0')throw Error('Studio offline')
       return {content:[{type:'text',text:'Executed '+actionCount}]}
     }
     throw Error('Onverwachte actie')
   }
 })})
 require('./src/ai/local-ai.cjs').generate=async(model,input,signal,plan)=>{
  if(input.startsWith('You repair existing Roblox Luau')&&input.includes('1|local active = false')&&input.includes('disabled'))return JSON.stringify({patches:[{file:1,edits:[{from:1,to:1,text:'local active = true'}]}]})
  if(input.includes('Je werkt in de verbonden Roblox Studio-wereld.')){
    if(!input.includes('Workspace.TestSpawn'))throw Error('Geen projectcontext')
    if(input.endsWith('Bouw de oefenbaan. Behoud de eerdere delen.')){
      proposals++
      if(proposals===1) return JSON.stringify({answer:'Alleen-lezen. Zal ik beginnen?'})
      if(!input.includes('Eerder uitgevoerd in deze opdracht')){
        if(!input.includes('Corrigeer het vorige'))throw Error('Geen verbeterpoging')
        return JSON.stringify({tool:'execute_luau',args:{code:'local p=Instance.new("Part", workspace);p.Name="Start";return p.Name'}})
      }
      if(input.includes('Executed 2'))return JSON.stringify({done:true,summary:'De oefenbaan is aangevuld.',open:'Speltest'})
      if(!input.includes('Executed 1')||!input.includes('plaats 1'))throw Error('Geen terugkoppeling')
      return JSON.stringify({tool:'build_parts',args:{parts:[{name:'Ramp',pos:[0,1,1],size:[8,2,8],rgb:[255,0,0]}]}})
    }
    if(input.endsWith('Bouw een rood blok'))return JSON.stringify({tool:'build_parts',args:{parts:[
      {name:'Red',pos:[0,1,1],size:[8,2,8],rgb:[255,0,0]}]}})
    if(input.endsWith('Voer een test uit'))return JSON.stringify({tool:'execute_luau',args:{code:'return 42'}})
    if(input.endsWith('Voer de fouttest uit'))return JSON.stringify({tool:'execute_luau',args:{code:'return 0'}})
    return JSON.stringify({answer:'TestSpawn staat in Workspace.'})
  }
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

test(
  'Studio in a normal conversation uses the usual AI team, survives a reload and never writes twice',
  { timeout: 15000 },
  async (t) => {
    const { action, get } = await fixture(t);
    const a = await action({ op: 'newChat' }),
      b = await action({ op: 'newChat' });
    const api = (key, items = {}, approved = false, status = 200) =>
      action({ op: 'studioChat', id: a, key, items, approved }, status);
    const { lease, label } = await api('connect');
    assert.equal(label, 'Sample place');
    assert.equal((await get('state')).studioChat.root, a);
    await action({ op: 'chat', id: a, task: 'Wijzig het bestand' }, 400);
    await action({ op: 'chat', id: b, items: { studio: lease }, task: 'Bouw een rood blok' }, 400);
    await action({ op: 'studio', key: 'close' }, 400);
    const wait = async (test) => {
      for (let i = 0; i < 120; i++) {
        const s = await get('state');
        if (test(s)) return s;
        await new Promise((resolve) => setTimeout(resolve, 16));
      }
      const s = await get('state');
      assert.fail(JSON.stringify(s.jobs[0]));
    };
    const chat = (id, task) => action({ op: 'chat', id, task, items: { studio: lease } });
    const finished = () => wait((s) => s.busy.length === 0);
    let id = await chat(a, 'Welke objecten staan in Workspace?');
    const first = (await finished()).jobs[0];
    assert.equal(first.edit, false);
    assert.equal(first.state, 'Klaar');
    assert.ok(first.team.length > 1);
    assert.ok(first.team.at(-1).sources.length);
    assert.match(first.team.at(-1).result, /TestSpawn/);
    id = await chat(id, 'Bouw een rood blok');
    assert.match((await finished()).jobs[0].team.at(-1).result, /Executed 1/);
    id = await chat(id, 'Voer een test uit');
    const request = (await wait((s) => s.studioChat?.approval)).studioChat.approval;
    assert.equal(request.job, id);
    const auth = { lease, ticket: request.ticket };
    assert.doesNotMatch(JSON.stringify(await get('state')), /return 42/);
    assert.equal((await api('preview', auth)).arguments.code, 'return 42');
    await api('close', { lease }, false, 400);
    await api('decision', auth, false);
    await api('decision', auth, true, 400);
    const denied = (await finished()).jobs[0];
    assert.match(denied.team.at(-1).result, /niet gewijzigd/);
    assert.equal(denied.state, 'Gestopt');
    id = await chat(id, 'Voer een test uit');
    const ok = (await wait((s) => s.studioChat?.approval)).studioChat.approval;
    await api('decision', { lease, ticket: ok.ticket }, true);
    assert.match((await finished()).jobs[0].team.at(-1).result, /Executed 2/);
    id = await chat(id, 'Voer de fouttest uit');
    const err = (await wait((s) => s.studioChat?.approval)).studioChat.approval;
    await api('decision', { lease, ticket: err.ticket }, true);
    const failed = await finished();
    assert.equal(failed.jobs[0].state, 'Fout');
    assert.ok(!failed.studioChat.approval);
    await action({ op: 'resume', id }, 400);
    await action({ op: 'chat', id: b, task: 'Welke kleur past bij dit logo?' });
    const normal = (await finished()).jobs[0];
    assert.equal(normal.studio, undefined);
    assert.match(normal.team.at(-1).result, /paars/);
    id = await chat(id, 'Voer een test uit');
    const stopped = (await wait((s) => s.studioChat?.approval)).studioChat.approval;
    await action({ op: 'stop', id });
    await api('decision', { lease, ticket: stopped.ticket }, true, 400);
    assert.equal((await finished()).jobs[0].state, 'Gestopt');
    await api('close', { lease });
    assert.equal((await get('state')).studioChat, null);
    await action({ op: 'chat', id, task: 'Bouw een rood blok', items: { studio: lease } }, 400);
  },
);

test(
  'a project can use Studio without turning its interview or queue into a disk edit',
  { timeout: 15000 },
  async (t) => {
    const { action, get } = await fixture(t);
    const id = await action({ op: 'create', task: 'World' });
    const { lease } = await action({ op: 'studioChat', key: 'connect', id });
    await action({ op: 'enqueue', id, items: ['Change files'] }, 400);
    await action({ op: 'trash', id }, 400);
    await action(
      { op: 'chat', id, task: 'Bouw een rood blok', build: true, items: { studio: lease } },
      400,
    );
    const turn = await action({
      op: 'chat',
      id,
      task: 'Welke objecten staan in Workspace?',
      interview: true,
      items: { studio: lease },
    });
    const pending = (await get('state')).jobs[0];
    assert.equal(pending.state, 'Wacht op jou');
    assert.ok(!pending.interview.questions.some((q) => q.id === 'intent'));
    const items = Object.fromEntries(
      pending.interview.questions.map((q) => [q.id, q.options?.[0] || 'Geef een kort overzicht']),
    );
    await action({ op: 'respond', id: turn, items, approved: true });
    for (let i = 0; i < 80 && (await get('state')).busy.length; i++)
      await new Promise((resolve) => setTimeout(resolve, 20));
    const done = (await get('state')).jobs[0];
    assert.equal(done.state, 'Klaar');
    assert.equal(done.edit, false);
    assert.equal(done.approved, false);
    assert.match(done.team.at(-1).result, /TestSpawn/);
    await action({ op: 'studioChat', key: 'close', id, items: { lease } });
  },
);

test(
  'Direct Studio in real chat corrects advice, takes two steps, checks the world and reports only observed actions',
  { timeout: 14000 },
  async (t) => {
    const { action, get } = await fixture(t);
    const a = await action({ op: 'newChat' });
    const setting = await action({ op: 'strategy', id: 'default', items: { studioAuto: true } });
    assert.equal(setting.studioAuto, true);
    const { lease, automatic } = await action({ op: 'studioChat', id: a, key: 'connect' });
    assert.equal(automatic, true);
    const send = (id, task) => action({ op: 'chat', id, items: { studio: lease }, task });
    async function finished(id) {
      for (let i = 0; i < 80; i++) {
        const s = await get('state');
        assert.ok(!s.studioChat?.approval);
        const j = s.jobs.find((x) => x.id === id);
        if (j && !s.busy.length) return j;
        await new Promise((resolve) => setTimeout(resolve, 35));
      }
      assert.fail('Timed out waiting for the Studio fixture.');
    }
    const task =
      'Bouw de oefenbaan. ' +
      'Ontwerpdetails en randvoorwaarden. '.repeat(1020) +
      '\nBouw de oefenbaan. Behoud de eerdere delen.';
    let id = await send(a, task);
    const success = await finished(id);
    assert.equal(success.state, 'Fout', success.team.at(-1).error);
    assert.deepEqual(
      success.studio.steps.map((x) => [x.tool, x.checked]),
      [
        ['execute_luau', true],
        ['build_parts', true],
      ],
    );
    assert.match(success.team.at(-1).error, /Nog niet afgerond/);
    assert.doesNotMatch(JSON.stringify(success), /Instance\.new|Zal ik beginnen/);
    id = await send(id, 'Bouw een school');
    const fail = await finished(id);
    assert.equal(fail.state, 'Fout');
    assert.match(fail.team.at(-1).error, /Geen wijziging naar Studio/);
    assert.equal(fail.studio.attempted, undefined);
    id = await send(id, 'Welke objecten staan er?');
    const read = await finished(id);
    assert.equal(read.state, 'Klaar');
    assert.equal(read.studio.attempted, undefined);
    assert.match(read.team.at(-1).result, /TestSpawn/);
    assert.doesNotMatch(read.team.at(-1).result, /Alleen gelezen/);
    await action({ op: 'studioChat', key: 'close', id: a, items: { lease } });
  },
);

test(
  'Live chat takes a failing test through Play, edit, full readback and a green retest without another message',
  { timeout: 14000 },
  async (t) => {
    const { action, get } = await fixture(t);
    const root = await action({ op: 'newChat' });
    await action({
      op: 'strategy',
      id: 'default',
      items: { studioAuto: true, studioChecks: true },
    });
    const { lease } = await action({ op: 'studioChat', id: root, key: 'connect' });
    const items = {
      studio: lease,
      studioTest: { paths: ['ServerScriptService.Demo'], checks: [] },
    };
    await action(
      {
        op: 'chat',
        id: root,
        task: 'Test de game en verbeter het script',
        items: { ...items, studioTest: { paths: ['game.X'], checks: [] } },
      },
      400,
    );
    const id = await action({
      op: 'chat',
      id: root,
      task: 'Test de game en verbeter het script',
      items,
    });
    for (let i = 0; i < 180; i++) {
      const s = await get('state');
      assert.ok(!s.studioChat?.approval);
      const job = s.jobs.find((x) => x.id === id);
      if (job && !s.busy.length) {
        assert.equal(job.state, 'Klaar', job.team.at(-1)?.error);
        assert.deepEqual(
          job.studio.tests.map((r) => r.checks.map((c) => c.pass)),
          [
            [true, false],
            [true, true],
          ],
        );
        assert.equal(job.studio.steps.length, 1);
        assert.equal(job.studio.steps[0].checked, true);
        assert.match(job.team.at(-1).result, /Ronde 2 · 2 van 2/);
        assert.doesNotMatch(JSON.stringify(job), /UV_CHECKS|local active =|disabled|old_string/);
        assert.equal(s.studioChat.busy, false);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 35));
    }
    assert.fail('Studio task stalled');
  },
);

test(
  'Bewerken in een losse chat maakt alleen de eigen werkmap en sluit Codex uit',
  { timeout: 15000 },
  async (t) => {
    const { action, get, dir } = await fixture(t);
    const id = await action({ op: 'newChat' });
    const next = await action({
      op: 'chat',
      id,
      task: 'Maak score.py met score 7 zonder Codex',
      build: true,
      intent: 'edit',
      approved: true,
    });
    for (let i = 0; i < 200 && (await get('state')).busy.length; i++)
      await new Promise((r) => setTimeout(r, 25));
    const job = (await get('state')).jobs.find((j) => j.id === next);
    assert.equal(job.withoutCodex, true);
    assert.equal(job.state, 'Klaar', job.team.at(-1)?.error);
    assert.ok(job.team.every((a) => !a.model.startsWith('gpt-')));
    assert.equal(
      fs.readFileSync(path.join(dir, 'Projecten', id, 'score.py'), 'utf8').trim(),
      'score = 7',
    );
  },
);
