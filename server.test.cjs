const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawn}=require('node:child_process'),{once}=require('node:events')
const {createInterface}=require('node:readline')
const {randomUUID}=require('node:crypto')
async function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'universe-http-'))
 // The fixture uses no account, quota or GPU. It writes only to a unique, temporary project.
 const script=String.raw`
 const q={at:Date.now(),windows:[],hold:true,hard:true,reason:'Test zonder Codex',reserve:5}
 const usage=require('./usage.cjs'),createMeter=usage.create
 usage.create=(dir,notify)=>createMeter(dir,notify,async()=>({}))
 const f=require('./fleet.cjs')
 f.create=({dir})=>({prefs:f.createPreferences(dir),status:async()=>({models:['Qwen 3 4B','Gemma 3 4B'],families:[],quota:q}),invalidate(){}})
 require('./local-ai.cjs').generate=async(model,input,signal,plan)=>{
  if(plan==='brief')return 'Dit tijdelijke advies wordt niet opgeslagen.'
  if(plan==='patch')return JSON.stringify({find:'',replace:'score = 7\n'})
  return 'De standaardkleur voor dit logo is paars.'
 }
 require('./universe.cjs')
 `
 const proc=spawn(process.execPath,['-e',script],{cwd:__dirname,env:{...process.env,GEMINI_API_KEY:'',UNIVERSE_DATA:dir},windowsHide:true})
 let err=''
 proc.stderr.on('data',b=>err+=String(b).slice(-200))
 t.after(async()=>{
  if(proc.exitCode===null&&proc.signalCode===null){const exited=once(proc,'exit');proc.kill();await exited}
  fs.rmSync(dir,{recursive:true,force:true})
 })
 const [url]=await Promise.race([once(createInterface({input:proc.stdout}),'line'),once(proc,'exit').then(()=>{throw Error('Server vroeg gestopt '+err)})])
 const origin=new URL(url).origin
 const action=async(data,code=200)=>{
  const response=await fetch(url+'/action',{method:'POST',headers:{Origin:origin},body:JSON.stringify(data)})
  const value=await response.json()
  assert.equal(response.status,code,code===200?String(value):'Onverwachte reactie')
  return value
 }
 const get=async name=>(await fetch(url+'/'+name)).json()
 return {url,get,action,dir}
}
test('Ongewijzigde projectlijst kost geen herhaalde chatdownload en reageert direct op wijzigingen',{timeout:15000},async t=>{
 const {url,action}=await fixture(t)
 const poll=async tag=>fetch(url+'/state',{headers:tag?{'If-None-Match':tag}:{}})
 let res=await poll(),tag=res.headers.get('etag')
 assert.ok(tag)
 assert.equal((await res.json()).jobs.length,0)
 const same=await poll(tag)
 assert.equal(same.status,304)
 assert.equal(await same.text(),'')
 const id=await action({op:'create',task:'Test '+randomUUID()})
 for(const params of [null,{op:'strategy',items:{access:'read'}},{op:'rename',task:'Nieuwe naam'},{op:'atlas',memory:{action:'add',type:'Feit'},task:'De ondertiteling staat bovenaan.'},{op:'trash'},{op:'restore'}]){
  if(params)await action({...params,id})
  res=await poll(tag)
  assert.equal(res.status,200)
  assert.notEqual(res.headers.get('etag'),tag)
  tag=res.headers.get('etag')
  const s=await res.json()
  if(params?.op==='strategy')assert.equal(s.crew[id].access,'read')
  if(params?.op==='rename')assert.equal(s.jobs[0].title,'Nieuwe naam')
  if(params?.op==='trash')assert.equal(s.jobs.length,0)
  if(params?.op==='restore')assert.equal(s.jobs[0].title,'Nieuwe naam')
 }
})
test('Eerst interview, dan gezamenlijk antwoord zonder Codex en alleen het kernpunt voor het project',{timeout:15000},async t=>{
 const {get,action}=await fixture(t)
 const id=await action({op:'create',task:'Logo'})
 const turn=await action({op:'chat',id,task:'fix dit',build:false})
 const pending=(await get('state')).jobs[0]
 assert.equal(pending.state,'Wacht op jou')
 assert.ok(!pending.clock?.since)
 assert.equal((await get('totals')).total,0)
 assert.deepEqual((await get('atlas')).rows,[])
 await action({op:'respond',id:turn,items:{subject:'Logo'}},400)
 const items={subject:'Het logo',result:'Welk paars past hier?',intent:'Alleen advies geven'}
 await action({op:'respond',id:turn,items})
 for(let i=0;i<60&&(await get('state')).busy.length;i++)await new Promise(r=>setTimeout(r,20))
 const ready=(await get('state')).jobs[0]
 assert.equal(ready.state,'Klaar')
 assert.equal(ready.clock.since,undefined)
 assert.ok(ready.clock.active>=0)
 assert.equal(ready.team.length,2)
 assert.equal(ready.team.at(-1).sources.length,1)
 assert.deepEqual((await get('atlas')).rows.map(r=>r.text),['De standaardkleur voor dit logo is paars.'])
 await action({op:'respond',id:turn,items},400)
})
