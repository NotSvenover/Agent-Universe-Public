const test=require('node:test'), assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const chat=require('../src/chat/chat.cjs');
test('Een vertakking bewaart alleen de eerdere gespreksinhoud en geen toegang of latere tekst', t=>{
 const dir=fs.mkdtempSync(path.join(require('os').tmpdir(),'chat2-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const jobs=[],start=()=>require('../src/projects/projects.cjs')({dir,base:dir,jobs,history:()=>[],running:new Map(),chat,save:()=>{}});
 const api=start(),id=api.action({op:'newChat'});
 for(const q of ['eerste vraag','later bericht']){
 const msg=chat.follow(jobs,jobs[0].id,q,false,dir);msg.state='Klaar';Object.assign(msg.team[0],{state:'Klaar',result:'antwoord '+q});jobs.unshift(msg)}
 const cut=jobs[1].id;
 const next=api.action({op:'branchChat',id,key:cut});
 const copy=jobs[0];assert.equal(copy.project,undefined);assert.equal(copy.branchHistory.length,1);
 const context=chat.recent(jobs,chat.follow(jobs,next,'vervolg',false,dir)).history;
 assert.match(context,/eerste vraag/);assert.doesNotMatch(context,/later bericht/);
 assert.throws(()=>api.action({op:'branchChat',id,key:next}));
 api.action({op:'chatOption',key:'pin',id,items:true});
 api.action({op:'chatOption',key:'archive',id,items:true});
 assert.equal(start().state().chatOptions[id].pin,true);
 assert.equal(start().state().chatOptions[id].archive,true);
 assert.throws(()=>api.action({op:'enqueue',id,items:['wijzig'],build:true}));
 api.action({op:'enqueue',id,items:['vertel meer'],build:false});
 assert.equal(api.state().waiting.length,1);
});
