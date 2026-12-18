const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const chat=require('./chat.cjs')
const {create,passages,relevant}=require('./memory.cjs')

function temp(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'universe-memory-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 return dir
}
function turn(id,task,text,rootId,created=200){
 return {id,task,rootId,created,state:'Klaar',team:[{stage:0,name:'Analist',result:text,state:'Klaar',role:'Zoek uit'}]}
}
function setup(t){
 const dir=temp(t),m=create(dir)
 const jobs=[turn('r','Maak een app','Gereed'),turn('b','Ander project','Klaar')]
 const act=(action,key,value,root='r')=>m.action(jobs,{id:root,key,memory:{action,value}})
 const add=(task,id='r',pin=false)=>m.action(jobs,{id,task,memory:{action:'add',type:'Feit',pin}})
 const ask=(task,id='r')=>m.action(jobs,{id,task,memory:{action:'preview'}})
 return {dir,m,jobs,act,add,ask}
}

test('no invented rows, missing projects and incomplete agents are not indexed',t=>{
 const {m,jobs}=setup(t)
 jobs.push({...turn('empty','Placeholder',''),empty:true},turn('x','A secret question','A secret response','removed'))
 jobs[0].team.push({state:'Fout',result:'error'},{state:'Bezig',result:'partial'})
 const view=m.view(jobs)
 assert.deepEqual(view.rows.map(r=>r.text),['Maak een app','Gereed','Ander project','Klaar'])
 assert.equal(new Set(view.rows.map(r=>r.key)).size,4)
 assert.deepEqual(m.view([]).rows,[])
})

test('old project context is found beyond the history window, without resurfacing another project',t=>{
 const {m,jobs,ask}=setup(t)
 jobs.unshift(turn('color','Mijn oude voorkeur','Ondertiteling in papajapaars','r',201))
 jobs.unshift(turn('other','Mijn andere voorkeur','Ondertiteling in granietgrijs','b',202))
 for(let i=0;i<18;i++)jobs.unshift(turn('q'+i,'Een losse vraag '+i,'Niets te melden','r',250+i))
 const question='Welke kleur hebben de captions?'
 const j=turn('latest',question,'','r',400)
 const short=chat.recent(jobs,j,true)
 assert.doesNotMatch(short.history,/papajapaars/)
 const preview=ask(question)
 assert.match(JSON.stringify(preview),/papajapaars/)
 assert.deepEqual(m.view(jobs).links,[])
 jobs.unshift(j)
 const hit=m.recall(jobs,j,short.history,true)
 assert.match(hit,/papajapaars/)
 assert.doesNotMatch(hit,/granietgrijs/)
 assert.equal(m.recall(jobs,j,short.history,true),hit)
 const after=m.view(jobs)
 assert.equal(after.rows.find(r=>r.turn==='color'&&r.type==='Resultaat').used,1)
 assert.equal(after.links.length,1)
 assert.equal(after.links[0].turn,j.id)
 assert.equal(after.links[0].from[0],preview[0].key)
 assert.equal(m.recall(jobs,{...j,canva:true},'',false),'')
 assert.equal(m.recall(jobs,{...j,task:'hemellichamen'},'',false),'')
})

test('reviewing any part affects the whole result and is reversible, with stable ids after restart',t=>{
 const {m,jobs,act,dir,ask}=setup(t)
 jobs.unshift(turn('prior','Keuze','Omgeving '.repeat(130)+'uniekevoorkeur','r'))
 const rows=m.view(jobs).rows.filter(r=>r.turn==='prior'&&r.slot===0)
 assert.ok(rows.length>1)
 const key=rows[0].key
 act('review',key,'good')
 assert.ok(create(dir).view(jobs).rows.filter(r=>r.source===rows[0].source).every(r=>r.review==='good'))
 act('review',key,'fix')
 assert.equal(ask('uniekevoorkeur').length,0)
 act('review',key,'')
 assert.equal(m.view(jobs).rows.find(r=>r.key===key).review,'')
 assert.throws(()=>act('review',key,'good','b'))
 assert.throws(()=>act('delete',key))
 assert.equal(jobs[0].task,'Keuze')
})

test('pin, hide, restore, disable and delete notes without touching the source chat',t=>{
 const {m,add,ask,act,jobs,dir}=setup(t)
 const before=JSON.stringify(jobs)
 const key=add('Eigen voorkeur: lichtgrijze knoppen')
 assert.equal(ask('bioscoopfilms').length,0)
 act('pinned',key,true)
 assert.equal(ask('bioscoopfilms')[0].key,key)
 assert.deepEqual(ask('knoppen','b'),[])
 act('hidden',key,true)
 assert.deepEqual(ask('knoppen'),[])
 act('hidden',key,false)
 assert.equal(ask('knoppen')[0].key,key)
 act('enable',null,false)
 assert.deepEqual(ask('knoppen'),[])
 assert.deepEqual(create(dir).view(jobs).disabled,['r'])
 act('enable',null,true)
 assert.equal(ask('knoppen').length,1)
 assert.equal(m.view(jobs.slice(1)).rows.some(r=>r.key===key),false)
 assert.throws(()=>m.action(jobs.slice(1),{id:'r',key,memory:{action:'delete'}}))
 act('delete',key)
 assert.equal(create(dir).view(jobs).rows.some(r=>r.key===key),false)
 assert.equal(JSON.stringify(jobs),before)
 assert.doesNotMatch(fs.readFileSync(path.join(dir,'brain-memory.json'),'utf8'),/lichtgrijze|Maak een app/)
})

test('memory crops long notes around matching text, excludes secrets and bounds per-query context',t=>{
 const {m,add,jobs,ask}=setup(t)
 assert.throws(()=>add('api_key = xxxxxxxxxxxxxxxxxxxxxxx'))
 assert.throws(()=>add('a'.repeat(1601)))
 assert.throws(()=>add('   '))
 jobs.push(turn('redact','wachtwoord: not-for-sharing','http://127.0.0.1:4333/privateaddress','r'))
 assert.doesNotMatch(JSON.stringify(m.view(jobs)),/not-for-sharing|privateaddress/)
 add('vlaggen '.repeat(120)+'de sleutelbloem staat links')
 assert.match(ask('sleutelbloem')[0].text,/sleutelbloem/)
 for(let i=0;i<9;i++)add('bonenstaak '+i)
 assert.equal(ask('bonenstaak').length,2)
 const j=turn('ask','bonenstaak','','r',Date.now()+1)
 assert.equal(JSON.parse(m.recall(jobs,j,'',false).split('\n').at(-1)).length,4)
 assert.equal(relevant([{text:'Aap',source:'1'},{text:'Aap',source:'2'}],'aap').length,1)
 assert.ok(passages('abc '.repeat(500)).every(s=>s.length<=720&&s.trim().length))
})

test('photos stay out of JSON and model input, and only visible project images may be loaded',t=>{
 const {m,jobs,ask,act}=setup(t)
 const photo=Buffer.from('ffd8ffe000104a4649460001ffd9','hex').toString('base64')
 const add=photo=>m.action(jobs,{id:'r',task:'Bloemen bij zonsondergang',memory:{action:'add',type:'Afbeelding',photo}})
 assert.throws(()=>add('not-an-image'))
 const key=add(photo)
 assert.equal(m.image(jobs,key).toString('base64'),photo)
 assert.throws(()=>m.image(jobs.slice(1),key))
 assert.ok(!JSON.stringify(m.view(jobs)).includes(photo))
 assert.ok(!JSON.stringify(ask('bloemen')).includes(photo))
 act('delete',key)
 assert.throws(()=>m.image(jobs,key))
})

test('damaged metadata cannot silently overwrite notes or break the ordinary chat',t=>{
 const dir=temp(t),file=path.join(dir,'brain-memory.json')
 fs.writeFileSync(file,'not JSON')
 const m=create(dir),jobs=[turn('r','Help','OK')]
 assert.equal(m.view(jobs).error,true)
 assert.equal(m.view(jobs).rows.length,2)
 assert.equal(m.recall(jobs,turn('n','vraag','','r'),'',true),'')
 assert.throws(()=>m.action(jobs,{id:'r',task:'test',memory:{action:'add',type:'Feit'}}))
 assert.equal(fs.readFileSync(file,'utf8'),'not JSON')
})

test('display preferences survive port changes and only accept recognized booleans',t=>{
 const dir=temp(t),m=create(dir)
 const set=(name,value)=>m.action([],{memory:{action:'display',name,value}})
 set('motion',false)
 set('dock',true)
 assert.throws(()=>set('__proto__',true))
 assert.throws(()=>set('labels','true'))
 assert.deepEqual(create(dir).view([]).prefs,{motion:false,dock:true})
 assert.equal(fs.existsSync(path.join(dir,'brain-memory.json')),false)
})
